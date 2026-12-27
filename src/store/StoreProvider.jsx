import React, { createContext, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react'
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

const ACTION_LABELS = {
  CREATE_GATE_ENTRY: 'New Gate Entry',
  CREATE_SCAFFOLDING_ENTRY: 'New Scaffolding Entry',
  GATE_ENTRY_CREATED: 'New Gate Entry',
  SCAFFOLDING_ENTRY_CREATED: 'New Scaffolding Entry',
  APPROVE_ENTRY: 'Gate Entry Approved',
  ENTRY_APPROVED: 'Gate Entry Approved',
  REJECT_ENTRY: 'Gate Entry Rejected',
  ENTRY_REJECTED: 'Gate Entry Rejected',
  ADD_TRIP: 'Trip Added',
  TRIP_ADDED: 'Trip Added',
  PRE_CLOSE: 'Pre-Close Submitted',
  PRE_CLOSE_SUBMITTED: 'Pre-Close Submitted',
  APPROVE_PRE_CLOSE: 'Pre-Close Approved',
  PRE_CLOSE_APPROVED: 'Pre-Close Approved',
  REJECT_PRE_CLOSE: 'Pre-Close Rejected',
  PRE_CLOSE_REJECTED: 'Pre-Close Rejected',
  UPDATE_PRE_CLOSE_DETAILS: 'Trips / Working Hours Edited',
  PRE_CLOSE_EDITED: 'Trips / Working Hours Edited',
  SUBMIT_BILLING: 'Bill Uploaded',
  BILL_SUBMITTED: 'Bill Uploaded',
  UPDATE_BILLING: 'Bill Details Edited',
  BILL_EDITED: 'Bill Details Edited',
  VERIFY_BILL: 'Bill Verified and Passed',
  BILL_VERIFIED_PASSED: 'Bill Verified and Passed',
  APPROVE_FULL_CLOSE: 'Job Card Fully Closed',
  FULLY_CLOSED: 'Job Card Fully Closed',
  ADMIN_UPDATE_JOB_CARD: 'Admin Edited Job Card',
  ADMIN_EDITED: 'Admin Edited Job Card',
  DELETE_JOB_CARD: 'Job Card Deleted',
}

const STATUS_LABELS = {
  PENDING_ENTRY_APPROVAL: 'Pending Entry Approval',
  APPROVED_FOR_WORK: 'Approved for Work',
  PENDING_PRECLOSE_APPROVAL: 'Pending Pre-Close Approval',
  PENDING_BILLING: 'Pending Billing',
  PENDING_BILL_VERIFICATION: 'Pending Bill Verification',
  PENDING_FULL_CLOSE_APPROVAL: 'Pending Full Close',
  FULLY_CLOSED: 'Fully Closed',
}

const SEEN_KEY = 'grs_notif_seen_at'
const MAX_NOTIFICATIONS = 80

function cardLabel(jc) {
  if (!jc) return ''
  return jc.gateEntry?.vehicleNumber || jc.gateEntry?.itemDescription || jc.id || ''
}

function isDuplicateNotification(list, n) {
  return list.some((x) => {
    if (x.id && x.id === n.id) return true
    if (!x.cardId || x.cardId !== n.cardId || x.label !== n.label) return false
    const diff = Math.abs(new Date(x.at || 0).getTime() - new Date(n.at || 0).getTime())
    return diff < 4000
  })
}

function mergeNotifications(prev, incoming) {
  const list = []
  for (const n of incoming) {
    if (!n || !n.at || !n.label) continue
    if (isDuplicateNotification(list, n) || isDuplicateNotification(prev, n)) continue
    list.push(n)
  }
  if (!list.length) return prev
  return [...list, ...prev].sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0)).slice(0, MAX_NOTIFICATIONS)
}

function localActivity(action, cards, actorRole) {
  if (!action?.type || action.type.startsWith('CREATE_')) return null
  const jc = cards.find((j) => j.id === action.id)
  const label = ACTION_LABELS[action.type]
  if (!label) return null
  const at = nowIso()
  return {
    id: `act_${Math.random().toString(36).slice(2)}_${at}`,
    cardId: action.id || null,
    label,
    byRole: action.byRole || actorRole || 'System',
    card: cardLabel(jc),
    note: action.reason || '',
    at,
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
  const [notifications, setNotifications] = useState([])
  const [seenAt, setSeenAt] = useState(() => {
    try { return localStorage.getItem(SEEN_KEY) || nowIso() } catch { return nowIso() }
  })
  const channelRef = useRef(null)
  const recentBroadcastRef = useRef(new Map())
  const stateRef = useRef(state)
  stateRef.current = state

  function addNotifications(list) {
    if (!list?.length) return
    setNotifications((prev) => mergeNotifications(prev, list))
  }

  function broadcastActivity(notification) {
    addNotifications([notification])
    const channel = channelRef.current
    if (channel) {
      try {
        channel.send({ type: 'broadcast', event: 'activity', payload: notification })
      } catch (e) {
        console.warn('Activity broadcast skipped', e)
      }
    }
  }

  function markNotificationsRead() {
    const at = nowIso()
    setSeenAt(at)
    try { localStorage.setItem(SEEN_KEY, at) } catch {}
  }

  function seedNotificationsFromCards(cards) {
    const items = []
    for (const jc of cards || []) {
      const label = cardLabel(jc)
      for (const a of (jc.audit || []).slice(-6)) {
        items.push({
          id: `audit_${jc.id}_${a.at}_${a.action}`,
          cardId: jc.id,
          label: ACTION_LABELS[a.action] || (a.action || '').replace(/_/g, ' '),
          byRole: a.byRole || 'System',
          card: label,
          note: a.note || '',
          at: a.at,
        })
      }
      const approvals = jc.approvals || {}
      const approvalEvents = [
        ['entryApprovedAt', 'Gate Entry Approved', 'entryApprovedBy'],
        ['preCloseApprovedAt', 'Pre-Close Approved', 'preCloseApprovedBy'],
        ['billVerifiedAt', 'Bill Verified and Passed', 'billVerifiedBy'],
        ['fullClosedAt', 'Job Card Fully Closed', 'fullClosedBy'],
      ]
      for (const [atKey, text, byKey] of approvalEvents) {
        if (approvals[atKey]) {
          items.push({
            id: `approval_${jc.id}_${atKey}_${approvals[atKey]}`,
            cardId: jc.id,
            label: text,
            byRole: approvals[byKey] || 'Devaraj',
            card: label,
            note: '',
            at: approvals[atKey],
          })
        }
      }
    }
    addNotifications(items.sort((a, b) => new Date(a.at || 0) - new Date(b.at || 0)))
    try {
      if (!localStorage.getItem(SEEN_KEY)) localStorage.setItem(SEEN_KEY, nowIso())
    } catch {}
  }

  useEffect(() => {
    if (!user) {
      dispatch({ type: 'LOAD', jobCards: [] })
      setNotifications([])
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
            const oldId = payload.old?.id
            if (oldId) {
              dispatch({ type: 'REMOVE_CARD', id: oldId })
              if (Date.now() - (recentBroadcastRef.current.get(oldId) || 0) >= 8000) {
                addNotifications([{
                  id: `del_${oldId}_${nowIso()}`,
                  cardId: oldId,
                  label: 'Job Card Deleted',
                  byRole: role || 'Admin',
                  card: cardLabel(stateRef.current.jobCards.find((j) => j.id === oldId)),
                  note: '',
                  at: nowIso(),
                }])
              }
            }
            return
          }
          const row = payload.new
          if (!row?.id) return
          const prev = stateRef.current.jobCards.find((j) => j.id === row.id)
          dispatch({
            type: 'UPSERT_REMOTE',
            card: { ...(row.data || {}), id: row.id, status: row.status },
          })
          // Fallback for changes made directly in the database (outside this app).
          const hadBroadcast = Date.now() - (recentBroadcastRef.current.get(row.id) || 0) < 8000
          const fallback = []
          if (!hadBroadcast) {
            const audit = row.data?.audit || []
            const prevAuditLen = prev?.audit?.length || 0
            for (const a of audit.slice(prevAuditLen)) {
              fallback.push({
                id: `audit_${row.id}_${a.at}_${a.action}`,
                cardId: row.id,
                label: ACTION_LABELS[a.action] || (a.action || '').replace(/_/g, ' '),
                byRole: a.byRole || 'System',
                card: cardLabel(row.data),
                note: a.note || '',
                at: a.at,
              })
            }
            if (fallback.length === 0 && prev && row.status && prev.status !== row.status) {
              fallback.push({
                id: `status_${row.id}_${row.status}_${row.updated_at || nowIso()}`,
                cardId: row.id,
                label: STATUS_LABELS[row.status] || `Status: ${row.status}`,
                byRole: role || 'System',
                card: cardLabel(row.data || prev),
                note: 'Status updated',
                at: row.updated_at || nowIso(),
              })
            }
          }
          if (fallback.length) addNotifications(fallback)
        }
      )
      .on('broadcast', { event: 'activity' }, ({ payload }) => {
        if (payload?.label) {
          if (payload.cardId) recentBroadcastRef.current.set(payload.cardId, Date.now())
          addNotifications([payload])
        }
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') channelRef.current = channel
      })

    channelRef.current = channel

    return () => {
      channelRef.current = null
      supabase.removeChannel(channel)
    }
  }, [user, role])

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
      seedNotificationsFromCards(list)
    } catch (e) {
      console.error('Error fetching job cards', e)
      // Last-resort fallback
      try {
        const { data, error } = await supabase.from('job_cards').select('*').order('created_at', { ascending: false })
        if (!error && data) {
          const list = data.map((row) => ({ ...(row.data || {}), id: row.id, status: row.status }))
          dispatch({ type: 'LOAD', jobCards: list })
          seedNotificationsFromCards(list)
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
        const activity = localActivity(action, state.jobCards, role)
        if (activity) broadcastActivity(activity)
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
          broadcastActivity({
            id: `act_${Math.random().toString(36).slice(2)}_${nowIso()}`,
            cardId: jobCard.id,
            label: ACTION_LABELS.CREATE_GATE_ENTRY,
            byRole: action.byRole || role || 'Security',
            card: cardLabel(jobCard),
            note: '',
            at: nowIso(),
          })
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
          broadcastActivity({
            id: `act_${Math.random().toString(36).slice(2)}_${nowIso()}`,
            cardId: jobCard.id,
            label: ACTION_LABELS.CREATE_SCAFFOLDING_ENTRY,
            byRole: action.byRole || role || 'Security',
            card: cardLabel(jobCard),
            note: '',
            at: nowIso(),
          })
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
      notifications,
      seenAt,
      markNotificationsRead,
    }),
    [state, user, role, notifications, seenAt],
  )

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used within StoreProvider')
  return ctx
}