import React, { createContext, useContext, useEffect, useMemo, useReducer } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../auth/AuthProvider'

const StoreContext = createContext(null)

const ROLES = ['Security', 'Devaraj', 'Sharath', 'Admin']
const VEHICLE_TYPES = ['Tractor', 'JCB', 'Crane', 'Tipper', 'Lorry']
const MATERIALS = ['Debris', 'M-Sand', 'Stone', 'Bricks', 'Tile', 'Chips']
const SCAFFOLDING_ITEMS = ['Wooden Pole', 'Platform', 'X Frame Set']

const STATUS = {
  PENDING_ENTRY_APPROVAL: 'PENDING_ENTRY_APPROVAL',
  APPROVED_FOR_WORK: 'APPROVED_FOR_WORK',
  PENDING_PRECLOSE_APPROVAL: 'PENDING_PRECLOSE_APPROVAL',
  PENDING_BILLING: 'PENDING_BILLING',
  PENDING_BILL_VERIFICATION: 'PENDING_BILL_VERIFICATION',
  PENDING_FULL_CLOSE_APPROVAL: 'PENDING_FULL_CLOSE_APPROVAL',
  FULLY_CLOSED: 'FULLY_CLOSED',
}

const initialState = {
  role: 'Security',
  jobCards: [],
}

function uid() {
  return 'jc_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8)
}

function nowIso() {
  return new Date().toISOString()
}

function formatTimestamp(iso) {
  if (!iso) return ''
  try {
    const d = new Date(iso)
    return d.toLocaleString()
  } catch {
    return iso
  }
}

function reducer(state, action) {
  switch (action.type) {
    case 'LOAD':
      return { ...state, jobCards: action.jobCards || [] }
    case 'PATCH_LOCAL': {
      const idx = state.jobCards.findIndex((j) => j.id === action.card.id)
      if (idx === -1) return { ...state, jobCards: [action.card, ...state.jobCards] }
      const next = [...state.jobCards]
      next[idx] = action.card
      return { ...state, jobCards: next }
    }
    case 'UPSERT_REMOTE': {
      const idx = state.jobCards.findIndex((j) => j.id === action.card.id)
      if (idx === -1) return { ...state, jobCards: [action.card, ...state.jobCards] }
      const cur = state.jobCards[idx]
      const inc = action.card
      const merged = {
        ...cur,
        ...inc,
        status: inc.status || cur.status,
        audit: (inc.audit?.length || 0) >= (cur.audit?.length || 0) ? inc.audit : cur.audit,
        approvals: { ...(cur.approvals || {}), ...(inc.approvals || {}) },
      }
      const next = [...state.jobCards]
      next[idx] = merged
      return { ...state, jobCards: next }
    }
    case 'REMOVE_CARD':
      return { ...state, jobCards: state.jobCards.filter((j) => j.id !== action.id) }
    default:
      return state
  }
}

export function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState)
  const { user, role } = useAuth()

  useEffect(() => {
    if (!user) {
      dispatch({ type: 'LOAD', jobCards: [] })
      return
    }

    fetchJobCards()

    const channel = supabase
      .channel('job_cards_realtime')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'job_cards',
        },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            if (payload.old?.id) dispatch({ type: 'REMOVE_CARD', id: payload.old.id })
            return
          }
          const row = payload.new
          if (!row?.id) return
          dispatch({
            type: 'UPSERT_REMOTE',
            card: { ...(row.data || {}), id: row.id, status: row.status },
          })
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [user])

  async function fetchJobCards() {
    try {
      // Load light metadata first so the approval status column is always authoritative.
      const { data: meta, error: metaError } = await supabase
        .from('job_cards')
        .select('id,status,created_at,updated_at')
        .order('created_at', { ascending: false })
      if (metaError) throw metaError
      const rows = meta || []
      const cards = new Map()
      // Fetch heavy data in small batches to avoid statement timeouts on large rows.
      for (let i = 0; i < rows.length; i += 4) {
        const chunk = rows.slice(i, i + 4)
        const results = await Promise.allSettled(
          chunk.map((r) => supabase.from('job_cards').select('data').eq('id', r.id).single())
        )
        results.forEach((res, idx) => {
          const r = chunk[idx]
          const row = res.status === 'fulfilled' && !res.value.error ? res.value.data : null
          const d = row?.data || null
          cards.set(r.id, {
            ...(d || {}),
            id: r.id,
            status: r.status,
            createdAt: r.created_at || d?.createdAt || d?.created_at,
            updatedAt: r.updated_at || d?.updatedAt || d?.updated_at,
          })
        })
      }
      let list = Array.from(cards.values())
      // Safety fallback: if per-row fetches returned no details, try a single full select.
      if (list.length > 0 && list.every((c) => !c.gateEntry && !c.category)) {
        const { data: full, error: fullErr } = await supabase
          .from('job_cards')
          .select('*')
          .order('created_at', { ascending: false })
        if (!fullErr && full?.length) {
          list = full.map((row) => ({ ...(row.data || {}), id: row.id, status: row.status }))
        }
      }
      dispatch({ type: 'LOAD', jobCards: list })
    } catch (e) {
      console.error('Error fetching job cards', e)
      // Last-resort fallback
      try {
        const { data, error } = await supabase.from('job_cards').select('*').order('created_at', { ascending: false })
        if (!error && data) {
          dispatch({ type: 'LOAD', jobCards: data.map((row) => ({ ...(row.data || {}), id: row.id, status: row.status })) })
        }
      } catch (_) {}
    }
  }

  async function saveJobCard(jobCard) {
    try {
      const { error } = await supabase.from('job_cards').upsert({
        id: jobCard.id,
        status: jobCard.status,
        data: jobCard,
        created_by: jobCard.created_by || user?.id,
        updated_at: new Date().toISOString(),
      })
      if (error) throw error
      return { ok: true }
    } catch (e) {
      console.error('Error saving job card', e)
      return { ok: false, error: e }
    }
  }

  // Approval / rejection actions only change the status column (and approval metadata locally).
  // This avoids rewriting multi-megabyte JSONB photo payloads, which caused timeouts and silent failures.
  async function updateApprovalStatus(action) {
    const jc = state.jobCards.find((j) => j.id === action.id)
    if (!jc) return
    if (action.type === 'APPROVE_FULL_CLOSE' && !jc.approvals?.billVerifiedAt) {
      alert('Bill must be verified and passed before final closure.')
      return
    }
    const byRole = action.byRole || role || 'Devaraj'
    const at = nowIso()
    const config = {
      APPROVE_ENTRY: {
        status: STATUS.APPROVED_FOR_WORK,
        auditAction: 'ENTRY_APPROVED',
        note: 'Gate entry approved',
        approvals: { entryApprovedAt: at, entryApprovedBy: byRole, entryRejectedAt: null, entryRejectedBy: null, entryRejectReason: null },
      },
      REJECT_ENTRY: {
        status: jc.status,
        auditAction: 'ENTRY_REJECTED',
        note: action.reason || 'Rejected',
        approvals: { entryRejectedAt: at, entryRejectedBy: byRole, entryRejectReason: action.reason || 'Rejected' },
      },
      APPROVE_PRE_CLOSE: {
        status: STATUS.PENDING_BILLING,
        auditAction: 'PRE_CLOSE_APPROVED',
        note: 'Pre-close approved',
        approvals: { preCloseApprovedAt: at, preCloseApprovedBy: byRole, preCloseRejectedAt: null, preCloseRejectedBy: null, preCloseRejectReason: null },
      },
      REJECT_PRE_CLOSE: {
        status: STATUS.APPROVED_FOR_WORK,
        auditAction: 'PRE_CLOSE_REJECTED',
        note: action.reason || 'Rejected',
        approvals: { preCloseRejectedAt: at, preCloseRejectedBy: byRole, preCloseRejectReason: action.reason || 'Rejected' },
      },
      VERIFY_BILL: {
        status: STATUS.PENDING_FULL_CLOSE_APPROVAL,
        auditAction: 'BILL_VERIFIED_PASSED',
        note: 'Bill verified and passed',
        approvals: { billVerifiedAt: at, billVerifiedBy: byRole },
      },
      APPROVE_FULL_CLOSE: {
        status: STATUS.FULLY_CLOSED,
        auditAction: 'FULLY_CLOSED',
        note: 'Job card fully closed',
        approvals: { fullClosedAt: at, fullClosedBy: byRole },
        closure: { closedAt: at, closedBy: byRole },
      },
    }[action.type]
    if (!config) return

    const updated = {
      ...jc,
      status: config.status,
      updatedAt: at,
      audit: [...(jc.audit || []), { at, byRole, action: config.auditAction, note: config.note }],
      approvals: { ...(jc.approvals || {}), ...config.approvals },
      ...(config.closure ? { closure: config.closure } : {}),
      ...(action.type === 'APPROVE_PRE_CLOSE' ? {
        preClose: {
          ...(jc.preClose || {}),
          workingHours: action.payload?.workingHours ?? jc.preClose?.workingHours ?? '',
          tripCountOverride: action.payload?.tripCountOverride ?? jc.preClose?.tripCountOverride ?? '',
        }
      } : {}),
    }
    dispatch({ type: 'PATCH_LOCAL', card: updated })

    const { error } = await supabase
      .from('job_cards')
      .update({ status: config.status, updated_at: at })
      .eq('id', action.id)
    if (error) {
      console.error('Error updating approval status', error)
      alert('Approval could not be saved: ' + (error.message || 'Please try again.'))
      await fetchJobCards()
      return
    }
    // Persist approval/audit details in JSONB only for small cards, so large cards never time out.
    if (JSON.stringify(updated).length < 300000) {
      await saveJobCard(updated)
    }
  }

  async function persistDataChange(card) {
    const res = await saveJobCard(card)
    if (!res.ok) {
      alert('Could not save changes: ' + (res.error?.message || 'Please try again.'))
      await fetchJobCards()
      return
    }
    dispatch({ type: 'PATCH_LOCAL', card })
  }

  const value = useMemo(
    () => ({
      state,
      dispatch: async (action) => {
        if (action.type === 'CREATE_GATE_ENTRY') {
          const jobCard = {
            id: uid(),
            category: 'vehicle',
            status: STATUS.PENDING_ENTRY_APPROVAL,
            createdAt: nowIso(),
            updatedAt: nowIso(),
            created_by: user?.id,
            audit: [{ at: nowIso(), byRole: action.byRole || role || 'Security', action: 'GATE_ENTRY_CREATED', note: 'Gate entry submitted' }],
            gateEntry: action.payload,
            trips: [],
            preClose: null,
            billing: null,
            closure: null,
            approvals: {
              entryApprovedAt: null,
              entryApprovedBy: null,
              entryRejectedAt: null,
              entryRejectedBy: null,
              entryRejectReason: null,
              preCloseApprovedAt: null,
              preCloseApprovedBy: null,
              preCloseRejectedAt: null,
              preCloseRejectedBy: null,
              preCloseRejectReason: null,
              fullClosedAt: null,
              fullClosedBy: null,
            },
          }
          await persistDataChange(jobCard)
          return
        }
        if (action.type === 'CREATE_SCAFFOLDING_ENTRY') {
          const jobCard = {
            id: uid(),
            category: 'scaffolding',
            status: STATUS.PENDING_ENTRY_APPROVAL,
            createdAt: nowIso(),
            updatedAt: nowIso(),
            created_by: user?.id,
            audit: [{ at: nowIso(), byRole: action.byRole || role || 'Security', action: 'SCAFFOLDING_ENTRY_CREATED', note: 'Scaffolding entry submitted' }],
            gateEntry: action.payload,
            trips: [],
            preClose: null,
            billing: null,
            closure: null,
            approvals: {
              entryApprovedAt: null,
              entryApprovedBy: null,
              entryRejectedAt: null,
              entryRejectedBy: null,
              entryRejectReason: null,
              preCloseApprovedAt: null,
              preCloseApprovedBy: null,
              preCloseRejectedAt: null,
              preCloseRejectedBy: null,
              preCloseRejectReason: null,
              fullClosedAt: null,
              fullClosedBy: null,
            },
          }
          await persistDataChange(jobCard)
          return
        }
        // ... rest of your existing actions can remain the same
        if (action.type === 'APPROVE_ENTRY' || action.type === 'REJECT_ENTRY') {
          await updateApprovalStatus(action)
          return
        }
        if (action.type === 'ADD_TRIP') {
          const jc = state.jobCards.find((j) => j.id === action.id)
          if (!jc) return
          const tripNumber = (jc.trips || []).length + 1
          const trip = { id: 't_' + Date.now().toString(36), tripNumber, materialType: action.payload.materialType, movement: action.payload.movement, timestamp: nowIso(), photo: action.payload.photo }
          const updated = { ...jc, updatedAt: nowIso(), trips: [...(jc.trips || []), trip], audit: [...(jc.audit || []), { at: nowIso(), byRole: action.byRole || role || 'Security', action: 'TRIP_ADDED', note: `Trip #${tripNumber} logged` }] }
          await persistDataChange(updated)
          return
        }
        if (action.type === 'PRE_CLOSE') {
          const jc = state.jobCards.find((j) => j.id === action.id)
          if (!jc) return
          const updated = {
            ...jc,
            status: STATUS.PENDING_PRECLOSE_APPROVAL,
            updatedAt: nowIso(),
            gateEntry: jc.category === 'scaffolding' ? {
              ...jc.gateEntry,
              outDate: action.payload.outDate || jc.gateEntry?.outDate || '',
              exitQuantity: action.payload.exitQuantity ?? jc.gateEntry?.exitQuantity ?? '',
              rentalDays: action.payload.rentalDays ?? jc.gateEntry?.rentalDays ?? 0,
              items: action.payload.items || jc.gateEntry?.items || [],
            } : jc.gateEntry,
            preClose: {
              outTime: action.payload.outTime || nowIso(),
              exitPhoto: action.payload.exitPhoto,
              workDetails: action.payload.workDetails || '',
              outDate: action.payload.outDate || '',
              exitQuantity: action.payload.exitQuantity ?? '',
              rentalDays: action.payload.rentalDays ?? '',
              items: action.payload.items || [],
              submittedAt: nowIso(),
            },
            audit: [...(jc.audit || []), { at: nowIso(), byRole: action.byRole || role || 'Security', action: 'PRE_CLOSE_SUBMITTED', note: 'Pre-close submitted' }],
          }
          await persistDataChange(updated)
          return
        }
        if (action.type === 'APPROVE_PRE_CLOSE' || action.type === 'REJECT_PRE_CLOSE') {
          await updateApprovalStatus(action)
          return
        }
        if (action.type === 'SUBMIT_BILLING') {
          const jc = state.jobCards.find((j) => j.id === action.id)
          if (!jc) return
          const updated = { ...jc, status: STATUS.PENDING_BILL_VERIFICATION, updatedAt: nowIso(), billing: { billReceived: action.payload.billReceived, invoiceNumber: action.payload.invoiceNumber, billAmount: action.payload.billAmount, inwardChecked: action.payload.inwardChecked, inwardEntry: action.payload.inwardEntry, xeroxPhoto: action.payload.xeroxPhoto, submittedAt: nowIso(), submittedBy: action.byRole || role || 'Sharath' }, audit: [...(jc.audit || []), { at: nowIso(), byRole: action.byRole || role || 'Sharath', action: 'BILL_SUBMITTED', note: 'Bill submitted' }] }
          await persistDataChange(updated)
          return
        }
        if (action.type === 'UPDATE_BILLING') {
          const jc = state.jobCards.find((j) => j.id === action.id)
          if (!jc) return
          const oldBilling = jc.billing || {}
          const changes = []
          if (oldBilling.billReceived !== action.payload.billReceived) changes.push({ field: 'Bill Received', from: oldBilling.billReceived, to: action.payload.billReceived })
          if (oldBilling.invoiceNumber !== action.payload.invoiceNumber) changes.push({ field: 'Invoice Number', from: oldBilling.invoiceNumber, to: action.payload.invoiceNumber })
          if (String(oldBilling.billAmount) !== String(action.payload.billAmount)) changes.push({ field: 'Bill Amount', from: oldBilling.billAmount, to: action.payload.billAmount })
          if (oldBilling.inwardChecked !== action.payload.inwardChecked) changes.push({ field: 'Inward Checked', from: oldBilling.inwardChecked ? 'Yes' : 'No', to: action.payload.inwardChecked ? 'Yes' : 'No' })
          if (oldBilling.inwardEntry !== action.payload.inwardEntry) changes.push({ field: 'Inward Entry', from: oldBilling.inwardEntry, to: action.payload.inwardEntry })
          const editEntry = {
            editedBy: action.byRole || role || 'Devaraj',
            editedAt: nowIso(),
            changes,
          }
          const updated = {
            ...jc,
            updatedAt: nowIso(),
            billing: {
              ...oldBilling,
              billReceived: action.payload.billReceived,
              invoiceNumber: action.payload.invoiceNumber,
              billAmount: action.payload.billAmount,
              inwardChecked: action.payload.inwardChecked,
              inwardEntry: action.payload.inwardEntry,
              xeroxPhoto: action.payload.xeroxPhoto || oldBilling.xeroxPhoto,
              billEdits: [...(oldBilling.billEdits || []), editEntry],
            },
            audit: [...(jc.audit || []), { at: nowIso(), byRole: action.byRole || role || 'Devaraj', action: 'BILL_EDITED', note: changes.length ? changes.map(c => `${c.field}: ${c.from} -> ${c.to}`).join(', ') : 'Bill details updated' }],
          }
          await persistDataChange(updated)
          return
        }
        if (action.type === 'UPDATE_PRE_CLOSE_DETAILS') {
          const jc = state.jobCards.find((j) => j.id === action.id)
          if (!jc) return
          const updated = {
            ...jc,
            updatedAt: nowIso(),
            preClose: {
              ...(jc.preClose || {}),
              workingHours: action.payload.workingHours ?? jc.preClose?.workingHours ?? '',
              tripCountOverride: action.payload.tripCountOverride ?? jc.preClose?.tripCountOverride ?? '',
              editedBy: action.byRole || role || 'Devaraj',
              editedAt: nowIso(),
            },
            audit: [...(jc.audit || []), { at: nowIso(), byRole: action.byRole || role || 'Devaraj', action: 'PRE_CLOSE_EDITED', note: `Pre-close details updated (working hours: ${action.payload.workingHours ?? '-'}, trips: ${action.payload.tripCountOverride ?? '-'})` }],
          }
          await persistDataChange(updated)
          return
        }
        if (action.type === 'DELETE_JOB_CARD') {
          const id = action.id
          const { error } = await supabase.from('job_cards').delete().eq('id', id)
          if (error) {
            console.error('Error deleting job card', error)
            alert('Could not delete job card: ' + (error.message || 'Please try again.'))
            return
          }
          dispatch({ type: 'REMOVE_CARD', id })
          return
        }
        if (action.type === 'ADMIN_UPDATE_JOB_CARD') {
          const jc = state.jobCards.find((j) => j.id === action.id)
          if (!jc) return
          const p = action.payload || {}
          const updated = {
            ...jc,
            ...p,
            gateEntry: { ...(jc.gateEntry || {}), ...(p.gateEntry || {}) },
            preClose: p.preClose ? { ...(jc.preClose || {}), ...(p.preClose || {}) } : jc.preClose,
            billing: p.billing ? { ...(jc.billing || {}), ...(p.billing || {}) } : jc.billing,
            updatedAt: nowIso(),
            audit: [...(jc.audit || []), { at: nowIso(), byRole: action.byRole || role || 'Admin', action: 'ADMIN_EDITED', note: action.note || 'Job card edited by admin' }],
          }
          await persistDataChange(updated)
          return
        }
        if (action.type === 'VERIFY_BILL' || action.type === 'APPROVE_FULL_CLOSE') {
          await updateApprovalStatus(action)
          return
        }
      },
      roles: ROLES,
      vehicleTypes: VEHICLE_TYPES,
      materials: MATERIALS,
      scaffoldingItems: SCAFFOLDING_ITEMS,
      status: STATUS,
      formatTimestamp,
      refresh: fetchJobCards,
    }),
    [state, user, role],
  )

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used within StoreProvider')
  return ctx
}