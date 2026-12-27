import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from './store/StoreProvider.jsx'
import CameraModal from './components/CameraModal.jsx'
import ProgressStepper from './components/ProgressStepper.jsx'
import { useAuth } from './auth/AuthProvider.jsx'
import Login from './auth/Login.jsx'
import {
  Plus,
  ShieldCheck,
  Truck,
  UserCog,
  ShoppingBag,
  Lock,
  Camera,
  Image as ImageIcon,
  FileText,
  CheckCircle2,
  XCircle,
  ClipboardList,
  Clock,
  MapPin,
  Phone,
  Hash,
  Building2,
  Receipt,
  BookOpen,
  LogOut,
  Crown,
  Trash2,
  Pencil,
  Bell,
  X,
} from 'lucide-react'

function tripCountFor(jc) {
  const v = jc?.preClose?.tripCountOverride
  return v !== undefined && v !== '' && v !== null ? v : (jc?.trips || []).length
}

function StatusPill({ status }) {
  const map = {
    PENDING_ENTRY_APPROVAL: { label: 'Pending Entry Approval', cls: 'bg-amber-100 text-amber-800' },
    APPROVED_FOR_WORK: { label: 'Approved for Work', cls: 'bg-sky-100 text-sky-800' },
    PENDING_PRECLOSE_APPROVAL: { label: 'Pending Pre-Close Approval', cls: 'bg-violet-100 text-violet-800' },
    PENDING_BILLING: { label: 'Pending Billing', cls: 'bg-orange-100 text-orange-800' },
    PENDING_BILL_VERIFICATION: { label: 'Pending Bill Verification', cls: 'bg-indigo-100 text-indigo-800' },
    PENDING_FULL_CLOSE_APPROVAL: { label: 'Pending Full Close', cls: 'bg-fuchsia-100 text-fuchsia-800' },
    FULLY_CLOSED: { label: 'Fully Closed', cls: 'bg-emerald-100 text-emerald-800' },
  }
  const m = map[status] || { label: status, cls: 'bg-slate-100 text-slate-700' }
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${m.cls}`}>{m.label}</span>
}

function Field({ label, children, hint }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      <span className="font-medium text-slate-800">{label}</span>
      {children}
      {hint && <span className="text-xs text-slate-500">{hint}</span>}
    </label>
  )
}

function Input(props) {
  return <input {...props} className={`w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm transition focus:border-safety-400 focus:outline-none focus:ring-2 focus:ring-safety-400/10 ${props.className || ''}`} />
}

function Select(props) {
  return <select {...props} className={`w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm transition focus:border-safety-400 focus:outline-none focus:ring-2 focus:ring-safety-400/10 ${props.className || ''}`} />
}

function Textarea(props) {
  return <textarea {...props} className={`w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm transition focus:border-safety-400 focus:outline-none focus:ring-2 focus:ring-safety-400/10 ${props.className || ''}`} />
}

function calcRentalDays(inDate, outDate) {
  if (!inDate) return 0
  const start = new Date(inDate)
  const end = outDate ? new Date(outDate) : new Date()
  start.setHours(0,0,0,0)
  end.setHours(0,0,0,0)
  const diff = Math.round((end - start) / (1000 * 60 * 60 * 24))
  return diff >= 0 ? diff : 0
}

export default function App() {
  const { state, dispatch, roles, vehicleTypes, materials, scaffoldingItems, formatTimestamp, notifications, seenAt, markNotificationsRead } = useStore()
  const { user, profile, role: authRole, loading: authLoading, signOut } = useAuth()
  const role = authRole || state.role

  if (authLoading) {
    return <div className="min-h-screen flex items-center justify-center text-slate-600">Loading...</div>
  }
  if (!user || !profile) {
    return <Login />
  }

  const [view, setView] = useState('list') // list | create | detail | history | scaffolding | create_scaffolding
  const [activeId, setActiveId] = useState(null)
  const [notifOpen, setNotifOpen] = useState(false)
  const [notifHighlightBefore, setNotifHighlightBefore] = useState(null)
  const [toast, setToast] = useState(null)
  const mountedAtRef = useRef(new Date().toISOString())
  const lastToastIdRef = useRef(null)

  const [camera, setCamera] = useState({ open: false, title: '', onCapture: null })

  // Create gate entry form
  const [gateForm, setGateForm] = useState({
    vehicleType: 'Tractor',
    vehicleNumber: '',
    vendorName: '',
    driverName: '',
    driverPhone: '',
    requesterName: '',
    location: '',
  })
  const [entryPhoto, setEntryPhoto] = useState(null)
  const inTimeNow = useMemo(() => new Date().toISOString(), [view])

  // Trip form
  const [tripForm, setTripForm] = useState({ materialType: materials[0], movement: 'Inside' })
  const [tripPhoto, setTripPhoto] = useState(null)

  // Pre-close
  const [preCloseForm, setPreCloseForm] = useState({ workDetails: '', outTime: new Date().toISOString() })
  const [exitPhoto, setExitPhoto] = useState(null)
  const [preCloseEdit, setPreCloseEdit] = useState({ workingHours: '', tripCount: '' })
  const [adminEditing, setAdminEditing] = useState(false)
  const [adminForm, setAdminForm] = useState(null)

  // Billing
  const [billForm, setBillForm] = useState({ billReceived: 'Yes', invoiceNumber: '', billAmount: '', inwardChecked: false, inwardEntry: '' })
  const [xeroxPhoto, setXeroxPhoto] = useState(null)
  const [billEditForm, setBillEditForm] = useState({ billReceived: 'Yes', invoiceNumber: '', billAmount: '', inwardChecked: false, inwardEntry: '' })
  const [billEditPhoto, setBillEditPhoto] = useState(null)

  // Scaffolding
  const [scafForm, setScafForm] = useState({
    inDate: new Date().toISOString().slice(0,10),
    items: [
      { name: 'Wooden Pole', entryQuantity: '' },
      { name: 'Platform', entryQuantity: '' },
      { name: 'X Frame Set', entryQuantity: '' },
    ],
    vendorName: '',
    vendorPhone: '',
    requesterName: '',
    location: '',
  })
  const [scafPhoto, setScafPhoto] = useState(null)
  const [scafExitForm, setScafExitForm] = useState({
    outDate: new Date().toISOString().slice(0,10),
    items: [
      { name: 'Wooden Pole', exitQuantity: '' },
      { name: 'Platform', exitQuantity: '' },
      { name: 'X Frame Set', exitQuantity: '' },
    ],
  })

  const activeJC = useMemo(() => state.jobCards.find((j) => j.id === activeId) || null, [state.jobCards, activeId])

  useEffect(() => { setAdminEditing(false) }, [activeJC?.id])

  useEffect(() => {
    const fresh = (notifications || []).find(
      (n) => new Date(n.at || 0).getTime() > new Date(mountedAtRef.current).getTime() && n.id !== lastToastIdRef.current,
    )
    if (!fresh) return
    lastToastIdRef.current = fresh.id
    setToast(fresh)
    const t = setTimeout(() => setToast((cur) => (cur?.id === fresh.id ? null : cur)), 7000)
    return () => clearTimeout(t)
  }, [notifications])

  const unreadCount = (notifications || []).filter((n) => new Date(n.at || 0).getTime() > new Date(seenAt || 0).getTime()).length

  useEffect(() => {
    if (activeJC?.billing && (role === 'Devaraj' || role === 'Admin')) {
      setBillEditForm({
        billReceived: activeJC.billing.billReceived || 'Yes',
        invoiceNumber: activeJC.billing.invoiceNumber || '',
        billAmount: activeJC.billing.billAmount || '',
        inwardChecked: !!activeJC.billing.inwardChecked,
        inwardEntry: activeJC.billing.inwardEntry || '',
      })
      setBillEditPhoto(null)
    }
    if (activeJC?.category === 'scaffolding') {
      const baseItems = (activeJC.gateEntry?.items && activeJC.gateEntry.items.length > 0)
        ? activeJC.gateEntry.items
        : [
            { name: activeJC.gateEntry?.itemDescription || 'Wooden Pole', entryQuantity: activeJC.gateEntry?.entryQuantity ?? 0, exitQuantity: activeJC.gateEntry?.exitQuantity ?? '' },
          ]
      setScafExitForm({
        outDate: activeJC.gateEntry?.outDate || new Date().toISOString().slice(0,10),
        items: baseItems.map((it) => ({
          name: it.name,
          entryQuantity: it.entryQuantity ?? 0,
          exitQuantity: it.exitQuantity ?? '',
        })),
      })
      setExitPhoto(null)
    }
    if (activeJC?.preClose) {
      const inIso = activeJC.gateEntry?.inTime
      const outIso = activeJC.preClose?.outTime
      let computed = ''
      if (inIso && outIso) {
        const a = new Date(inIso)
        const b = new Date(outIso)
        if (!Number.isNaN(a.getTime()) && !Number.isNaN(b.getTime()) && b >= a) {
          const mins = Math.round((b - a) / 60000)
          computed = `${Math.floor(mins / 60)}h ${mins % 60}m`
        }
      }
      setPreCloseEdit({
        workingHours: activeJC.preClose?.workingHours ?? computed,
        tripCount: activeJC.preClose?.tripCountOverride ?? (activeJC.trips || []).length,
      })
    }
  }, [activeJC?.id, activeJC?.billing, role, activeJC?.category, activeJC?.gateEntry?.outDate, activeJC?.gateEntry?.exitQuantity, activeJC?.preClose, activeJC?.gateEntry?.inTime, activeJC?.trips?.length])

  function openCamera(title, onCapture) {
    setCamera({ open: true, title, onCapture })
  }

  function validatePhone(p) {
    return /^[0-9]{10}$/.test(p)
  }

  function canCreateGate() {
    if (role !== 'Security' && role !== 'Admin' && role !== 'Sharath') return false
    const v = gateForm
    if (!v.vehicleType) return false
    if (!v.vehicleNumber.trim()) return false
    if (!v.vendorName.trim()) return false
    if (!v.driverName.trim()) return false
    if (!v.driverPhone.trim()) return false
    if (!validatePhone(v.driverPhone.trim())) return false
    if (!v.requesterName.trim()) return false
    if (!v.location.trim()) return false
    if (!entryPhoto) return false
    return true
  }

  function canCreateScaffolding() {
    if (role !== 'Security' && role !== 'Admin' && role !== 'Sharath') return false
    const s = scafForm
    if (!s.inDate) return false
    const hasAnyQty = (s.items || []).some((it) => it.entryQuantity !== '' && Number(it.entryQuantity) > 0)
    if (!hasAnyQty) return false
    if (!s.vendorName.trim()) return false
    if (!s.vendorPhone.trim()) return false
    if (!/^[0-9]{10}$/.test(s.vendorPhone.trim())) return false
    if (!s.requesterName.trim()) return false
    if (!s.location.trim()) return false
    if (!scafPhoto) return false
    return true
  }

  function submitScaffoldingEntry() {
    if (!canCreateScaffolding()) {
      alert('Please fill all mandatory scaffolding entry fields: In Date, at least one item Entry Quantity, Vendor Name, Vendor Phone (10 digits), Requester Name, Location and Entry Photo.')
      return
    }
    const items = (scafForm.items || []).map((it) => ({
      name: it.name,
      entryQuantity: it.entryQuantity === '' ? 0 : Number(it.entryQuantity),
      exitQuantity: 0,
    }))
    const summary = items.filter(i => i.entryQuantity > 0).map(i => `${i.name} (${i.entryQuantity})`).join(', ')
    dispatch({
      type: 'CREATE_SCAFFOLDING_ENTRY',
      byRole: role,
      payload: {
        inTime: scafForm.inDate ? new Date(scafForm.inDate).toISOString() : new Date().toISOString(),
        itemDescription: summary || 'Scaffolding Items',
        inDate: scafForm.inDate,
        items,
        entryQuantity: items.reduce((s, i) => s + (Number(i.entryQuantity) || 0), 0),
        exitQuantity: '',
        outDate: '',
        rentalDays: 0,
        vendorName: scafForm.vendorName.trim(),
        vendorPhone: scafForm.vendorPhone.trim(),
        requesterName: scafForm.requesterName.trim(),
        location: scafForm.location.trim(),
        notes: '',
        entryPhoto: scafPhoto,
        vehicleNumber: summary || 'Scaffolding Items',
        vehicleType: 'Scaffolding',
        driverName: '-',
        driverPhone: scafForm.vendorPhone.trim(),
      },
    })
    setScafForm({ inDate: new Date().toISOString().slice(0,10), items: [ { name: 'Wooden Pole', entryQuantity: '' }, { name: 'Platform', entryQuantity: '' }, { name: 'X Frame Set', entryQuantity: '' } ], vendorName: '', vendorPhone: '', requesterName: '', location: '' })
    setScafPhoto(null)
    setView('scaffolding')
  }

  function submitGateEntry() {
    if (!canCreateGate()) {
      alert('Please fill all mandatory fields: Vehicle Type, Vehicle Number, Vendor Name, Driver Name, Driver Phone (10 digits), Requester Name, Location and capture the Gate Entry Photo.')
      return
    }
    dispatch({
      type: 'CREATE_GATE_ENTRY',
      byRole: role,
      payload: {
        inTime: inTimeNow,
        vehicleType: gateForm.vehicleType,
        vehicleNumber: gateForm.vehicleNumber.trim().toUpperCase(),
        vendorName: gateForm.vendorName.trim(),
        driverName: gateForm.driverName.trim(),
        driverPhone: gateForm.driverPhone.trim(),
        requesterName: gateForm.requesterName.trim(),
        location: gateForm.location.trim(),
        entryPhoto,
      },
    })
    // reset
    setGateForm({ vehicleType: 'Tractor', vehicleNumber: '', vendorName: '', driverName: '', driverPhone: '', requesterName: '', location: '' })
    setEntryPhoto(null)
    setView('list')
  }

  function approveEntry(id) {
    if (role !== 'Devaraj' && role !== 'Admin') return
    dispatch({ type: 'APPROVE_ENTRY', id, byRole: role })
  }

  function rejectEntry(id) {
    if (role !== 'Devaraj' && role !== 'Admin') return
    const reason = window.prompt('Enter rejection reason (optional):') || 'Rejected'
    dispatch({ type: 'REJECT_ENTRY', id, reason, byRole: role })
  }

  function canAddTrip(jc) {
    if (role !== 'Security' && role !== 'Admin' && role !== 'Sharath') return false
    if (jc.status !== 'APPROVED_FOR_WORK') return false
    if (!tripForm.materialType) return false
    if (!tripForm.movement) return false
    if (!tripPhoto) return false
    return true
  }

  function addTrip(jc) {
    if (!canAddTrip(jc)) {
      alert('Please select Material Type, Movement and capture the mandatory Trip Photo before adding a trip.')
      return
    }
    dispatch({ type: 'ADD_TRIP', id: jc.id, byRole: role, payload: { materialType: tripForm.materialType, movement: tripForm.movement, photo: tripPhoto } })
    setTripPhoto(null)
  }

  function canPreClose(jc) {
    if (role !== 'Security' && role !== 'Admin' && role !== 'Sharath') return false
    if (jc.status !== 'APPROVED_FOR_WORK') return false
    if (jc.category === 'scaffolding') {
      if (!scafExitForm.outDate) return false
      const items = scafExitForm.items || []
      const hasAny = items.some((it) => it.exitQuantity !== '' && Number(it.exitQuantity) >= 0)
      // require at least one exit qty entered (can be 0, but must be provided) and at least one > 0 overall? keep simple: at least one > 0
      const hasPositive = items.some((it) => it.exitQuantity !== '' && Number(it.exitQuantity) > 0)
      if (!hasPositive) return false
      if (!exitPhoto) return false
      return true
    }
    const vt = jc.gateEntry?.vehicleType
    if (vt === 'Tractor') {
      if ((jc.trips || []).length < 1) return false
    } else {
      if (!preCloseForm.workDetails?.trim()) return false
    }
    if (!exitPhoto) return false
    return true
  }

  function submitPreClose(jc) {
    if (!canPreClose(jc)) {
      if (jc.category === 'scaffolding') {
        alert('Please fill Out Date, Exit Quantity and capture mandatory Exit Photo before Pre-Close.')
      } else {
        const vt = jc.gateEntry?.vehicleType
        if (vt === 'Tractor') {
          alert('Please add at least 1 trip and capture the mandatory Exit Photo before Pre-Close.')
        } else {
          alert('Please enter Work Details/Description and capture the mandatory Exit/Work Photo before Pre-Close.')
        }
      }
      return
    }
    if (jc.category === 'scaffolding') {
      const rentalDays = calcRentalDays(jc.gateEntry?.inDate, scafExitForm.outDate)
      const items = (scafExitForm.items || []).map((it) => ({
        name: it.name,
        entryQuantity: Number(it.entryQuantity ?? 0),
        exitQuantity: it.exitQuantity === '' ? 0 : Number(it.exitQuantity),
      }))
      const totalExit = items.reduce((s, i) => s + (Number(i.exitQuantity) || 0), 0)
      dispatch({
        type: 'PRE_CLOSE',
        id: jc.id,
        byRole: role,
        payload: {
          outTime: scafExitForm.outDate ? new Date(scafExitForm.outDate).toISOString() : new Date().toISOString(),
          exitPhoto,
          workDetails: '',
          outDate: scafExitForm.outDate,
          exitQuantity: totalExit,
          rentalDays,
          items,
        },
      })
      setExitPhoto(null)
      return
    }
    dispatch({
      type: 'PRE_CLOSE',
      id: jc.id,
      byRole: role,
      payload: {
        outTime: preCloseForm.outTime || new Date().toISOString(),
        exitPhoto,
        workDetails: preCloseForm.workDetails?.trim() || '',
      },
    })
    setExitPhoto(null)
    setPreCloseForm({ workDetails: '', outTime: new Date().toISOString() })
  }

  function preCloseEditPayload(jc) {
    const isJcb = (jc.gateEntry?.vehicleType || '').toLowerCase() === 'jcb'
    return isJcb
      ? { workingHours: preCloseEdit.workingHours }
      : { tripCountOverride: preCloseEdit.tripCount }
  }

  function savePreCloseDetails(jc) {
    if (role !== 'Devaraj' && role !== 'Admin') return
    dispatch({
      type: 'UPDATE_PRE_CLOSE_DETAILS',
      id: jc.id,
      byRole: role,
      payload: preCloseEditPayload(jc),
    })
  }

  function approvePreClose(id) {
    if (role !== 'Devaraj' && role !== 'Admin') return
    const jc = state.jobCards.find((j) => j.id === id)
    if (!jc) return
    dispatch({
      type: 'APPROVE_PRE_CLOSE',
      id,
      byRole: role,
      payload: preCloseEditPayload(jc),
    })
  }

  function startAdminEdit(jc) {
    setAdminEditing(true)
    setAdminForm({
      status: jc.status || 'PENDING_ENTRY_APPROVAL',
      vehicleNumber: jc.gateEntry?.vehicleNumber || '',
      vehicleType: jc.gateEntry?.vehicleType || 'Tractor',
      vendorName: jc.gateEntry?.vendorName || '',
      driverName: jc.gateEntry?.driverName || '',
      driverPhone: jc.gateEntry?.driverPhone || '',
      requesterName: jc.gateEntry?.requesterName || '',
      location: jc.gateEntry?.location || '',
      inTime: jc.gateEntry?.inTime ? new Date(jc.gateEntry.inTime).toISOString().slice(0,16) : '',
      outTime: jc.preClose?.outTime ? new Date(jc.preClose.outTime).toISOString().slice(0,16) : '',
      workDetails: jc.preClose?.workDetails || '',
      workingHours: jc.preClose?.workingHours || '',
      tripCountOverride: jc.preClose?.tripCountOverride ?? (jc.trips || []).length,
      billReceived: jc.billing?.billReceived || 'Yes',
      invoiceNumber: jc.billing?.invoiceNumber || '',
      billAmount: jc.billing?.billAmount ?? '',
      inwardChecked: !!jc.billing?.inwardChecked,
      inwardEntry: jc.billing?.inwardEntry || '',
      // scaffolding
      inDate: jc.gateEntry?.inDate || '',
      outDate: jc.gateEntry?.outDate || '',
      vendorPhone: jc.gateEntry?.vendorPhone || '',
      entryQuantity: jc.gateEntry?.entryQuantity ?? '',
      exitQuantity: jc.gateEntry?.exitQuantity ?? '',
      items: (jc.gateEntry?.items || jc.preClose?.items || []).map((it) => ({ ...it })),
      // photo replacements (optional)
      entryPhoto: null,
      exitPhoto: null,
      xeroxPhoto: null,
    })
  }

  function saveAdminEdit(jc) {
    if (!adminForm) return
    const items = (adminForm.items || []).map((it) => ({
      ...it,
      entryQuantity: it.entryQuantity === '' || it.entryQuantity === undefined ? 0 : Number(it.entryQuantity),
      exitQuantity: it.exitQuantity === '' || it.exitQuantity === undefined ? 0 : Number(it.exitQuantity),
    }))
    const hasItems = items.length > 0
    const isJcb = (jc.gateEntry?.vehicleType || '').toLowerCase() === 'jcb'
    const metricEdit = isJcb
      ? { workingHours: adminForm.workingHours }
      : { tripCountOverride: adminForm.tripCountOverride }
    const payload = {
      status: adminForm.status || jc.status,
      gateEntry: {
        vehicleNumber: adminForm.vehicleNumber,
        vehicleType: adminForm.vehicleType,
        vendorName: adminForm.vendorName,
        driverName: adminForm.driverName,
        driverPhone: adminForm.driverPhone,
        requesterName: adminForm.requesterName,
        location: adminForm.location,
        inTime: adminForm.inTime ? new Date(adminForm.inTime).toISOString() : jc.gateEntry?.inTime,
        inDate: adminForm.inDate || jc.gateEntry?.inDate,
        outDate: adminForm.outDate || jc.gateEntry?.outDate,
        vendorPhone: adminForm.vendorPhone || jc.gateEntry?.vendorPhone,
        entryQuantity: adminForm.entryQuantity === '' ? jc.gateEntry?.entryQuantity : Number(adminForm.entryQuantity),
        exitQuantity: adminForm.exitQuantity === '' ? jc.gateEntry?.exitQuantity : Number(adminForm.exitQuantity),
        ...(hasItems ? { items } : {}),
        ...(adminForm.entryPhoto ? { entryPhoto: adminForm.entryPhoto } : {}),
      },
      preClose: jc.preClose ? {
        outTime: adminForm.outTime ? new Date(adminForm.outTime).toISOString() : jc.preClose?.outTime,
        workDetails: adminForm.workDetails,
        ...metricEdit,
        ...(hasItems ? { items } : {}),
        ...(adminForm.exitPhoto ? { exitPhoto: adminForm.exitPhoto } : {}),
      } : (adminForm.outTime || adminForm.workDetails || adminForm.exitPhoto || (isJcb ? adminForm.workingHours : adminForm.tripCountOverride !== '') ? {
        outTime: adminForm.outTime ? new Date(adminForm.outTime).toISOString() : null,
        workDetails: adminForm.workDetails,
        ...metricEdit,
        ...(adminForm.exitPhoto ? { exitPhoto: adminForm.exitPhoto } : {}),
      } : null),
      billing: jc.billing ? {
        billReceived: adminForm.billReceived,
        invoiceNumber: adminForm.invoiceNumber,
        billAmount: adminForm.billAmount,
        inwardChecked: adminForm.inwardChecked,
        inwardEntry: adminForm.inwardEntry,
        ...(adminForm.xeroxPhoto ? { xeroxPhoto: adminForm.xeroxPhoto } : {}),
      } : jc.billing,
    }
    dispatch({ type: 'ADMIN_UPDATE_JOB_CARD', id: jc.id, byRole: role, payload, note: 'Job card edited by admin' })
    setAdminEditing(false)
  }

  function deleteJobCard(jc) {
    if (role !== 'Admin') return
    const ok = window.confirm(`Delete job card ${jc.gateEntry?.vehicleNumber || jc.gateEntry?.itemDescription || jc.id}? This cannot be undone.`)
    if (!ok) return
    dispatch({ type: 'DELETE_JOB_CARD', id: jc.id })
    setView(jc.category === 'scaffolding' ? 'scaffolding' : 'list')
  }

  function rejectPreClose(id) {
    if (role !== 'Devaraj' && role !== 'Admin') return
    const reason = window.prompt('Enter rejection reason (optional):') || 'Pre-close rejected'
    dispatch({ type: 'REJECT_PRE_CLOSE', id, reason, byRole: role })
  }

  function canSubmitBilling(jc) {
    if (role !== 'Sharath' && role !== 'Admin') return false
    if (jc.status !== 'PENDING_BILLING') return false
    if (!billForm.billReceived) return false
    if (!billForm.invoiceNumber.trim()) return false
    if (billForm.billAmount === '' || billForm.billAmount === null || billForm.billAmount === undefined) return false
    const amt = Number(billForm.billAmount)
    if (isNaN(amt) || amt <= 0) return false
    if (!billForm.inwardChecked) return false
    if (!billForm.inwardEntry.trim()) return false
    if (!xeroxPhoto) return false
    return true
  }

  function submitBilling(jc) {
    if (!canSubmitBilling(jc)) {
      alert('All billing fields are mandatory: Bill/Invoice Received, Invoice Number, Bill Amount (> 0), Cross-Checked with Inward Book (checkbox), Inward Book Entry/Page No., and Xerox/Invoice Copy photo.')
      return
    }
    dispatch({
      type: 'SUBMIT_BILLING',
      id: jc.id,
      byRole: role,
      payload: {
        billReceived: billForm.billReceived,
        invoiceNumber: billForm.invoiceNumber.trim(),
        billAmount: billForm.billAmount,
        inwardChecked: billForm.inwardChecked,
        inwardEntry: billForm.inwardEntry.trim(),
        xeroxPhoto,
      },
    })
    setXeroxPhoto(null)
    setBillForm({ billReceived: 'Yes', invoiceNumber: '', billAmount: '', inwardChecked: false, inwardEntry: '' })
  }

  function verifyBill(id) {
    if (role !== 'Devaraj' && role !== 'Admin') return
    dispatch({ type: 'VERIFY_BILL', id, byRole: role })
  }

  function approveFullClose(id) {
    if (role !== 'Devaraj' && role !== 'Admin') return
    dispatch({ type: 'APPROVE_FULL_CLOSE', id, byRole: role })
  }

  function openImage(dataUrl) {
    if (!dataUrl) return
    try {
      const parts = dataUrl.split(',')
      const mime = parts[0].match(/:(.*?);/)?.[1] || 'image/jpeg'
      const binary = atob(parts[1])
      const len = binary.length
      const bytes = new Uint8Array(len)
      for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i)
      const blob = new Blob([bytes], { type: mime })
      const url = URL.createObjectURL(blob)
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (e) {
      const w = window.open()
      if (w) {
        w.document.write(`<img src="${dataUrl}" style="max-width:100%;height:auto;" />`)
        w.document.close()
      }
    }
  }

  function updateBillAsDevaraj(jc) {
    if (role !== 'Devaraj' && role !== 'Admin') return
    if (!jc.billing) return
    if (!billEditForm.invoiceNumber.trim()) {
      alert('Invoice Number is mandatory')
      return
    }
    if (billEditForm.billAmount === '' || billEditForm.billAmount === null) {
      alert('Bill Amount is mandatory')
      return
    }
    const amt = Number(billEditForm.billAmount)
    if (isNaN(amt) || amt <= 0) {
      alert('Bill Amount must be greater than 0')
      return
    }
    if (!billEditForm.inwardChecked) {
      alert('Please check Cross-Checked with Inward Book')
      return
    }
    if (!billEditForm.inwardEntry.trim()) {
      alert('Inward Book Entry/Page No. is mandatory')
      return
    }
    dispatch({
      type: 'UPDATE_BILLING',
      id: jc.id,
      byRole: role,
      payload: {
        billReceived: billEditForm.billReceived,
        invoiceNumber: billEditForm.invoiceNumber.trim(),
        billAmount: billEditForm.billAmount,
        inwardChecked: billEditForm.inwardChecked,
        inwardEntry: billEditForm.inwardEntry.trim(),
        xeroxPhoto: billEditPhoto || jc.billing.xeroxPhoto,
      },
    })
    setBillEditPhoto(null)
    alert('Bill updated successfully')
  }

  const [historySearch, setHistorySearch] = useState({ vehicleNumber: '', date: '' })
  const [reportFrom, setReportFrom] = useState('')
  const [reportTo, setReportTo] = useState('')

  const queue = useMemo(() => {
    return state.jobCards.filter((jc) => (jc.category || 'vehicle') === 'vehicle')
  }, [state.jobCards])

  const scaffoldingQueue = useMemo(() => {
    return state.jobCards.filter((jc) => jc.category === 'scaffolding')
  }, [state.jobCards])

  const historyCards = useMemo(() => {
    return state.jobCards.filter((jc) => {
      const vn = (historySearch.vehicleNumber || '').trim().toLowerCase()
      const dt = historySearch.date
      const matchVN = !vn || (jc.gateEntry?.vehicleNumber || '').toLowerCase().includes(vn)
      let matchDate = true
      if (dt) {
        const inTime = jc.gateEntry?.inTime ? new Date(jc.gateEntry.inTime) : null
        if (inTime) {
          const y = inTime.getFullYear()
          const m = String(inTime.getMonth() + 1).padStart(2, '0')
          const d = String(inTime.getDate()).padStart(2, '0')
          matchDate = `${y}-${m}-${d}` === dt
        } else {
          matchDate = false
        }
      }
      return matchVN && matchDate
    })
  }, [state.jobCards, historySearch])

  function toDateKey(iso) {
    if (!iso) return ''
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
  }

  function formatDateOnly(iso) {
    if (!iso) return '-'
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return '-'
    return d.toLocaleDateString()
  }

  function calcWorkingHours(inIso, outIso) {
    if (!inIso || !outIso) return '-'
    const a = new Date(inIso)
    const b = new Date(outIso)
    if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) || b < a) return '-'
    const mins = Math.round((b - a) / 60000)
    const hrs = Math.floor(mins / 60)
    const rem = mins % 60
    return `${hrs}h ${rem}m`
  }

  function generateBillReportPdf() {
    if (!reportFrom || !reportTo) {
      alert('Please select From and To dates for the report.')
      return
    }
    if (reportFrom > reportTo) {
      alert('From date cannot be after To date.')
      return
    }
    const rows = state.jobCards
      .filter((jc) => (jc.category || 'vehicle') === 'vehicle')
      .filter((jc) => jc.approvals?.entryApprovedBy === 'Devaraj')
      .filter((jc) => {
        const k = toDateKey(jc.gateEntry?.inTime)
        return k >= reportFrom && k <= reportTo
      })
      .sort((a, b) => new Date(a.gateEntry?.inTime || 0) - new Date(b.gateEntry?.inTime || 0))

    if (rows.length === 0) {
      alert('No Devaraj-approved vehicle entries found for the selected date range.')
      return
    }

    const esc = (v) => String(v ?? '-')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')

    const isBillVerified = (jc) => !!jc.approvals?.billVerifiedAt || (jc.status === 'FULLY_CLOSED' && !!jc.billing?.submittedAt) || jc.status === 'PENDING_FULL_CLOSE_APPROVAL'
    const verifiedRows = rows.filter(isBillVerified)
    const otherRows = rows.filter((jc) => !isBillVerified(jc))

    const renderRows = (list) => list.map((jc, i) => {
      const isJcb = (jc.gateEntry?.vehicleType || '').toLowerCase() === 'jcb'
      const inTime = jc.gateEntry?.inTime ? formatTimestamp(jc.gateEntry.inTime) : '-'
      const outTime = jc.preClose?.outTime ? formatTimestamp(jc.preClose.outTime) : '-'
      const workingHours = isJcb ? (jc.preClose?.workingHours || calcWorkingHours(jc.gateEntry?.inTime, jc.preClose?.outTime)) : '-'
      const tripCount = tripCountFor(jc)
      return `<tr>
        <td>${i + 1}</td>
        <td>${esc(formatDateOnly(jc.gateEntry?.inTime))}</td>
        <td>${esc(jc.gateEntry?.vehicleNumber)}</td>
        <td>${esc(jc.gateEntry?.vehicleType)}</td>
        <td>${esc(jc.gateEntry?.vendorName)}</td>
        <td style="text-align:center">${esc(tripCount)}</td>
        <td>${esc(inTime)}</td>
        <td>${esc(outTime)}</td>
        <td style="text-align:center">${esc(workingHours)}</td>
      </tr>`
    }).join('') || `<tr><td colspan="9" style="text-align:center;color:#666;">No records</td></tr>`

    const section = (title, list) => `
      <h2 style="margin:18px 0 8px;font-size:15px;">${esc(title)} (${list.length})</h2>
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Date</th>
            <th>Vehicle Number</th>
            <th>Vehicle Type</th>
            <th>Vendor Name</th>
            <th>No. of Trips</th>
            <th>In Time</th>
            <th>Out Time</th>
            <th>JCB Working Hours</th>
          </tr>
        </thead>
        <tbody>${renderRows(list)}</tbody>
      </table>`

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Devaraj Approved Vehicle Report</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 24px; color: #111; }
    h1 { margin: 0 0 4px; font-size: 22px; }
    .meta { margin: 0 0 16px; color: #444; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid #999; padding: 6px 8px; vertical-align: top; }
    th { background: #f3f4f6; text-align: left; }
    .foot { margin-top: 12px; font-size: 12px; color: #444; }
    @media print { body { margin: 10mm; } }
  </style>
</head>
<body>
  <h1>Vehicle Entry Report (Approved by Devaraj)</h1>
  <p class="meta">Period (Entry Date): ${esc(reportFrom)} to ${esc(reportTo)} &nbsp;|&nbsp; Generated: ${esc(new Date().toLocaleString())}</p>
  ${section('Bill Verified and Passed', verifiedRows)}
  ${section('Not Verified / Pending', otherRows)}
  <p class="foot">Total records: ${rows.length} &nbsp;|&nbsp; Note: JCB rows include In Time, Out Time and Working Hours.</p>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`

    const w = window.open('', '_blank')
    if (!w) {
      alert('Popup blocked. Please allow popups to generate the PDF report.')
      return
    }
    w.document.open()
    w.document.write(html)
    w.document.close()
  }

  function renderPreCloseDetailsBody() {
    const isJcb = (activeJC.gateEntry?.vehicleType || '').toLowerCase() === 'jcb'
    return (
      <>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <p className="text-xs text-slate-500">OUT Time</p>
            <p className="text-sm font-medium text-slate-900">{formatTimestamp(activeJC.preClose.outTime)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Submitted</p>
            <p className="text-sm font-medium text-slate-900">{formatTimestamp(activeJC.preClose.submittedAt)}</p>
          </div>
          {activeJC.preClose.workDetails && (
            <div className="sm:col-span-2">
              <p className="text-xs text-slate-500">Work Details</p>
              <p className="text-sm text-slate-900">{activeJC.preClose.workDetails}</p>
            </div>
          )}
          {isJcb ? (
            <div>
              <p className="text-xs text-slate-500">No. of Working Hours</p>
              <p className="text-sm font-medium text-slate-900">{activeJC.preClose.workingHours || '-'}</p>
            </div>
          ) : (
            <div>
              <p className="text-xs text-slate-500">No. of Trips</p>
              <p className="text-sm font-medium text-slate-900">{tripCountFor(activeJC)}</p>
            </div>
          )}
        </div>
        {(role === 'Devaraj' || role === 'Admin') && (
          <div className="mt-4 rounded-2xl border border-violet-100 bg-violet-50/60 p-4">
            <p className="text-sm font-medium text-slate-900">
              {isJcb ? 'Edit No. of Working Hours' : 'Edit No. of Trips'}
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {isJcb ? (
                <Field label="No. of Working Hours">
                  <Input value={preCloseEdit.workingHours} onChange={(e) => setPreCloseEdit({ ...preCloseEdit, workingHours: e.target.value })} placeholder="e.g. 5h 30m" />
                </Field>
              ) : (
                <Field label="No. of Trips">
                  <Input type="number" min="0" value={preCloseEdit.tripCount} onChange={(e) => setPreCloseEdit({ ...preCloseEdit, tripCount: e.target.value })} placeholder="0" />
                </Field>
              )}
            </div>
            <button type="button" onClick={() => savePreCloseDetails(activeJC)} className="mt-3 flex items-center gap-2 rounded-full bg-violet-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-violet-500">
              <CheckCircle2 className="h-4 w-4" /> Save Changes
            </button>
          </div>
        )}
        {activeJC.preClose.exitPhoto && (
          <div className="mt-4 overflow-hidden rounded-2xl">
            <img src={activeJC.preClose.exitPhoto.dataUrl} alt="Exit" className="h-56 w-full object-cover" />
            <div className="flex items-center justify-between bg-slate-50 px-4 py-2 text-xs text-slate-500">
              <span>Live Exit/Work Photo</span>
              <span>{formatTimestamp(activeJC.preClose.exitPhoto.timestamp)}</span>
            </div>
          </div>
        )}
      </>
    )
  }

  return (
    <div className="min-h-screen">
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 flex max-w-sm items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-float">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-safety-100 text-safety-700">
            <Bell className="h-4 w-4" />
          </div>
          <div className="flex-1">
            <p className="text-xs font-semibold text-safety-700">Live update • {toast.byRole || 'System'}</p>
            <p className="text-sm font-medium text-slate-900">{toast.label}</p>
            {toast.card && <p className="text-xs text-slate-500">{toast.card}</p>}
          </div>
          <button type="button" onClick={() => setToast(null)} className="rounded-full p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      <header className="sticky top-0 z-40 border-b border-white/60 bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-ink-950 text-safety-400 shadow-float">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-lg font-semibold text-slate-900">GateFlow</p>
              <p className="text-xs text-slate-500">Vehicle Gate Entry • Job Card • Purchase Management</p>
              <p className="text-[10px] font-semibold text-safety-600">v2 · Bill Verified &amp; Passed</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <button
                type="button"
                aria-label="Notifications"
                onClick={() => {
                  if (notifOpen) {
                    setNotifOpen(false)
                    setNotifHighlightBefore(null)
                  } else {
                    setNotifHighlightBefore(seenAt)
                    setNotifOpen(true)
                    markNotificationsRead()
                  }
                }}
                className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-600 px-1 text-[11px] font-bold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 top-12 z-50 w-[min(92vw,380px)] rounded-3xl border border-slate-200 bg-white p-4 shadow-float">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900">Notifications</p>
                      <p className="text-xs text-slate-500">Edits, deletes &amp; changes from all users</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={markNotificationsRead} className="rounded-full px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100">Mark all read</button>
                      <button type="button" onClick={() => { setNotifOpen(false); setNotifHighlightBefore(null) }} className="rounded-full p-1 text-slate-500 hover:bg-slate-100">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 flex max-h-[60vh] flex-col gap-2 overflow-y-auto">
                    {(notifications || []).length === 0 ? (
                      <p className="py-8 text-center text-sm text-slate-500">No updates yet</p>
                    ) : (notifications || []).slice(0, 60).map((n) => {
                      const isFresh = new Date(n.at || 0).getTime() > new Date(notifHighlightBefore ?? seenAt ?? 0).getTime()
                      const canOpen = !!n.cardId && state.jobCards.some((j) => j.id === n.cardId)
                      return (
                        <button
                          type="button"
                          key={n.id}
                          disabled={!canOpen}
                          onClick={() => { setActiveId(n.cardId); setView('detail'); setNotifOpen(false); setNotifHighlightBefore(null) }}
                          className={`rounded-2xl p-3 text-left transition ${canOpen ? 'hover:bg-slate-100' : 'cursor-default'} ${isFresh ? 'bg-amber-50/80 ring-1 ring-amber-200' : 'bg-slate-50'}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-700">{n.byRole || 'System'}</span>
                            <span className="text-[11px] text-slate-400">{formatTimestamp(n.at)}</span>
                          </div>
                          <p className="mt-1 text-sm font-medium text-slate-900">{n.label}</p>
                          {n.card && <p className="text-xs text-slate-500">{n.card}{n.note ? ` • ${n.note}` : ''}</p>}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5">
              {role === 'Security' && <ShieldCheck className="h-4 w-4 text-slate-600" />}
              {role === 'Devaraj' && <UserCog className="h-4 w-4 text-slate-600" />}
              {role === 'Sharath' && <ShoppingBag className="h-4 w-4 text-slate-600" />}
              {role === 'Admin' && <Crown className="h-4 w-4 text-amber-600" />}
              <div>
                <p className="text-sm font-medium text-slate-900 leading-none">{profile?.full_name || user?.email}</p>
                <p className="text-xs text-slate-500 leading-none mt-0.5">{role}</p>
              </div>
            </div>
            {(role === 'Security' || role === 'Admin' || role === 'Sharath') && (
              <button
                onClick={() => setView('create')}
                className="flex items-center gap-2 rounded-full bg-safety-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-safety-400"
              >
                <Plus className="h-4 w-4" />
                New Gate Entry
              </button>
            )}
            {(role === 'Security' || role === 'Admin' || role === 'Sharath') && (
              <button
                onClick={() => setView('create_scaffolding')}
                className="flex items-center gap-2 rounded-full bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-400"
              >
                <Plus className="h-4 w-4" />
                New Scaffolding Entry
              </button>
            )}
            <button onClick={() => setView('list')} className={`rounded-full px-4 py-2 text-sm font-medium transition hover:bg-slate-100 hover:text-slate-900 ${view === 'list' ? 'bg-slate-100 text-slate-900 font-semibold' : 'text-slate-600'}`}>
              Job Cards
            </button>
            <button onClick={() => setView('scaffolding')} className={`rounded-full px-4 py-2 text-sm font-medium transition hover:bg-slate-100 hover:text-slate-900 ${view === 'scaffolding' ? 'bg-slate-100 text-slate-900 font-semibold' : 'text-slate-600'}`}>
              Scaffolding
            </button>
            <button onClick={() => setView('history')} className={`rounded-full px-4 py-2 text-sm font-medium transition hover:bg-slate-100 hover:text-slate-900 ${view === 'history' ? 'bg-slate-100 text-slate-900 font-semibold' : 'text-slate-600'}`}>
              History
            </button>
            <button onClick={signOut} className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-100 hover:text-slate-900">
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6">
        {view === 'list' && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="font-display text-xl font-semibold text-slate-900">Job Cards</h1>
                <p className="text-sm text-slate-500">All job cards visible to all users</p>
              </div>
              <div className="text-sm text-slate-500">{queue.length} card(s)</div>
            </div>
            {queue.length === 0 && (
              <div className="flex flex-col items-center justify-center gap-2 rounded-3xl border border-dashed border-slate-300 bg-white/60 py-12 text-center">
                <ClipboardList className="h-8 w-8 text-slate-400" />
                <p className="font-medium text-slate-700">No job cards in this queue</p>
                <p className="text-sm text-slate-500">Switch role or create a gate entry as Security</p>
              </div>
            )}
            <div className="grid gap-3">
              {queue.map((jc) => (
                <button
                  key={jc.id}
                  onClick={() => {
                    setActiveId(jc.id)
                    setView('detail')
                  }}
                  className="flex flex-col gap-3 rounded-3xl border border-white/80 bg-white/80 p-5 text-left shadow-card transition hover:-translate-y-0.5 hover:shadow-float"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-ink-950/90 text-safety-400">
                        <Truck className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="font-medium text-slate-900">{jc.gateEntry?.vehicleNumber}</p>
                        <p className="text-sm text-slate-500">
                          {jc.gateEntry?.vehicleType} • {jc.gateEntry?.vendorName}
                        </p>
                      </div>
                    </div>
                    <StatusPill status={jc.status} />
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-sm text-slate-500">
                    <span className="flex items-center gap-1.5">
                      <Clock className="h-4 w-4" />
                      IN: {formatTimestamp(jc.gateEntry?.inTime)}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <MapPin className="h-4 w-4" />
                      {jc.gateEntry?.location}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Phone className="h-4 w-4" />
                      {jc.gateEntry?.driverPhone}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Hash className="h-4 w-4" />
                      Trips: {tripCountFor(jc)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {view === 'scaffolding' && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="font-display text-xl font-semibold text-slate-900">Scaffolding Rental Tracker</h1>
                <p className="text-sm text-slate-500">All scaffolding entries visible to all users</p>
              </div>
              <div className="text-sm text-slate-500">{scaffoldingQueue.length} record(s)</div>
            </div>
            {scaffoldingQueue.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-3xl border border-dashed border-slate-300 bg-white/60 py-12 text-center">
                <ClipboardList className="h-8 w-8 text-slate-400" />
                <p className="font-medium text-slate-700">No scaffolding entries yet</p>
                <p className="text-sm text-slate-500">Create a scaffolding entry to start tracking</p>
              </div>
            ) : (
              <div className="grid gap-3">
                {scaffoldingQueue.map((jc) => (
                  <button
                    key={jc.id}
                    onClick={() => { setActiveId(jc.id); setView('detail') }}
                    className="flex flex-col gap-3 rounded-3xl border border-white/80 bg-white/80 p-5 text-left shadow-card transition hover:-translate-y-0.5 hover:shadow-float"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-700">
                          <ClipboardList className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="font-medium text-slate-900">{jc.gateEntry?.itemDescription}</p>
                          <p className="text-sm text-slate-500">{jc.gateEntry?.vendorName} • {jc.gateEntry?.location}</p>
                        </div>
                      </div>
                      <StatusPill status={jc.status} />
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-sm text-slate-500">
                      <span>In Date: {jc.gateEntry?.inDate || '-'}</span>
                      <span>Out Date: {jc.gateEntry?.outDate || '-'}</span>
                      <span className="font-medium text-slate-700">Rental Days: {calcRentalDays(jc.gateEntry?.inDate, jc.gateEntry?.outDate)}</span>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      {(jc.gateEntry?.items?.length ? jc.gateEntry.items : [{ name: jc.gateEntry?.itemDescription, entryQuantity: jc.gateEntry?.entryQuantity, exitQuantity: jc.gateEntry?.exitQuantity }]).filter(it => (Number(it.entryQuantity) || 0) > 0 || (Number(it.exitQuantity) || 0) > 0 || !jc.gateEntry?.items?.length).map((it, idx) => (
                        <span key={idx} className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-800 ring-1 ring-amber-200">{it.name}: IN {it.entryQuantity ?? 0} / OUT {it.exitQuantity ?? 0}</span>
                      ))}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {view === 'create_scaffolding' && (role === 'Security' || role === 'Admin' || role === 'Sharath') && (
          <div className="flex flex-col gap-6">
            <div>
              <h1 className="font-display text-xl font-semibold text-slate-900">New Scaffolding Entry</h1>
              <p className="text-sm text-slate-500">Entry details (photo & approval mandatory)</p>
            </div>
            <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
              <div className="rounded-3xl border border-white/80 bg-white/80 p-6 shadow-card">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="In Date">
                    <Input type="date" value={scafForm.inDate} onChange={(e) => setScafForm({ ...scafForm, inDate: e.target.value })} />
                  </Field>
                  <Field label="Vendor Name">
                    <Input value={scafForm.vendorName} onChange={(e) => setScafForm({ ...scafForm, vendorName: e.target.value })} placeholder="Vendor name" />
                  </Field>
                  <Field label="Vendor Phone Number">
                    <Input value={scafForm.vendorPhone} onChange={(e) => setScafForm({ ...scafForm, vendorPhone: e.target.value.replace(/[^0-9]/g, '').slice(0, 10) })} placeholder="10-digit number" />
                  </Field>
                  <Field label="Requester Name">
                    <Input value={scafForm.requesterName} onChange={(e) => setScafForm({ ...scafForm, requesterName: e.target.value })} placeholder="Requester name" />
                  </Field>
                  <Field label="Location">
                    <Input value={scafForm.location} onChange={(e) => setScafForm({ ...scafForm, location: e.target.value })} placeholder="Site / Location" />
                  </Field>
                  <div className="sm:col-span-2">
                    <p className="text-sm font-medium text-slate-800 mb-2">Item Quantities (Entry)</p>
                    <div className="grid gap-3">
                      {(scafForm.items || []).map((it, idx) => (
                        <div key={it.name} className="grid grid-cols-[1fr_140px] items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                          <span className="text-sm text-slate-800">{it.name}</span>
                          <Input type="number" min="0" value={it.entryQuantity} onChange={(e) => {
                            const next = [...scafForm.items]
                            next[idx] = { ...next[idx], entryQuantity: e.target.value }
                            setScafForm({ ...scafForm, items: next })
                          }} placeholder="Qty" />
                        </div>
                      ))}
                    </div>
                    <p className="mt-2 text-xs text-slate-500">Enter quantity for one or more items in the same job card.</p>
                  </div>
                </div>
              </div>
              <div className="flex flex-col gap-4">
                <div className="rounded-3xl border border-white/80 bg-white/80 p-6 shadow-card">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Camera className="h-5 w-5 text-safety-500" />
                      <div>
                        <p className="font-medium text-slate-900">Mandatory Entry Photo</p>
                        <p className="text-sm text-slate-500">Capture or upload scaffolding photo</p>
                      </div>
                    </div>
                    <button onClick={() => openCamera('Scaffolding Entry Photo', (img) => setScafPhoto(img))} className="rounded-full bg-ink-950 px-4 py-2 text-sm font-semibold text-white transition hover:bg-ink-900">Open Camera</button>
                  </div>
                  {scafPhoto ? (
                    <div className="mt-4 overflow-hidden rounded-2xl">
                      <img src={scafPhoto.dataUrl} alt="Scaffolding" className="h-64 w-full object-cover" />
                      <div className="flex items-center justify-between bg-slate-50 px-4 py-2 text-xs text-slate-500">
                        <span>Photo</span>
                        <span>{formatTimestamp(scafPhoto.timestamp)}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 py-10 text-center">
                      <ImageIcon className="h-6 w-6 text-slate-400" />
                      <p className="text-sm text-slate-600">No photo captured yet</p>
                    </div>
                  )}
                </div>
                <button onClick={submitScaffoldingEntry} disabled={!canCreateScaffolding()} className="flex items-center justify-center gap-2 rounded-full bg-safety-500 px-6 py-3 text-sm font-semibold text-slate-950 transition hover:bg-safety-400 disabled:cursor-not-allowed disabled:opacity-50">
                  <CheckCircle2 className="h-4 w-4" />
                  Submit Scaffolding Entry
                </button>
              </div>
            </div>
          </div>
        )}

        {view === 'history' && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h1 className="font-display text-xl font-semibold text-slate-900">History</h1>
                <p className="text-sm text-slate-500">Search all job card entries by vehicle number or date</p>
              </div>
              <div className="text-sm text-slate-500">{historyCards.length} record(s)</div>
            </div>
            <div className="grid gap-3 rounded-3xl border border-white/80 bg-white/80 p-4 shadow-card sm:grid-cols-3">
              <Field label="Search by Vehicle Number">
                <Input value={historySearch.vehicleNumber} onChange={(e) => setHistorySearch({ ...historySearch, vehicleNumber: e.target.value.toUpperCase() })} placeholder="e.g. KA-01-AB-1234" />
              </Field>
              <Field label="Search by Date">
                <Input type="date" value={historySearch.date} onChange={(e) => setHistorySearch({ ...historySearch, date: e.target.value })} />
              </Field>
              <div className="flex items-end">
                <button onClick={() => setHistorySearch({ vehicleNumber: '', date: '' })} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50">Clear Filters</button>
              </div>
            </div>

            <div className="rounded-3xl border border-white/80 bg-white/80 p-4 shadow-card">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="font-medium text-slate-900">Vehicle Entry Report (PDF)</p>
                  <p className="text-sm text-slate-500">Select date range by entry date. Shows internal team entries approved by Devaraj (includes Date, Vehicle No, Vendor, Trips; JCB includes In/Out time and Working Hours).</p>
                </div>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <Field label="From Date">
                  <Input type="date" value={reportFrom} onChange={(e) => setReportFrom(e.target.value)} />
                </Field>
                <Field label="To Date">
                  <Input type="date" value={reportTo} onChange={(e) => setReportTo(e.target.value)} />
                </Field>
                <div className="flex items-end">
                  <button onClick={generateBillReportPdf} className="flex w-full items-center justify-center gap-2 rounded-xl bg-ink-950 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-ink-900">
                    <FileText className="h-4 w-4" />
                    Generate PDF Report
                  </button>
                </div>
              </div>
            </div>
            {historyCards.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-3xl border border-dashed border-slate-300 bg-white/60 py-12 text-center">
                <ClipboardList className="h-8 w-8 text-slate-400" />
                <p className="font-medium text-slate-700">No records found</p>
                <p className="text-sm text-slate-500">Try changing vehicle number or date filter</p>
              </div>
            ) : (
              <div className="grid gap-3">
                {historyCards.map((jc) => (
                  <button
                    key={jc.id}
                    onClick={() => { setActiveId(jc.id); setView('detail') }}
                    className="flex flex-col gap-3 rounded-3xl border border-white/80 bg-white/80 p-5 text-left shadow-card transition hover:-translate-y-0.5 hover:shadow-float"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-ink-950/90 text-safety-400">
                          <Truck className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="font-medium text-slate-900">{jc.gateEntry?.vehicleNumber}</p>
                          <p className="text-sm text-slate-500">{jc.gateEntry?.vehicleType} • {jc.gateEntry?.vendorName}</p>
                        </div>
                      </div>
                      <StatusPill status={jc.status} />
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-sm text-slate-500">
                      <span className="flex items-center gap-1.5"><Clock className="h-4 w-4" />IN: {formatTimestamp(jc.gateEntry?.inTime)}</span>
                      <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4" />{jc.gateEntry?.location}</span>
                      <span className="flex items-center gap-1.5"><Hash className="h-4 w-4" />Trips: {tripCountFor(jc)}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {view === 'create' && (role === 'Security' || role === 'Admin' || role === 'Sharath') && (
          <div className="flex flex-col gap-6">
            <div>
              <h1 className="font-display text-xl font-semibold text-slate-900">New Gate Entry</h1>
              <p className="text-sm text-slate-500">Stage 1 • Mandatory live photo capture</p>
            </div>
            <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
              <div className="rounded-3xl border border-white/80 bg-white/80 p-6 shadow-card">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Vehicle Type">
                    <Select value={gateForm.vehicleType} onChange={(e) => setGateForm({ ...gateForm, vehicleType: e.target.value })}>
                      {vehicleTypes.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="IN Time">
                    <Input value={formatTimestamp(inTimeNow)} readOnly />
                  </Field>
                  <Field label="Vehicle Number">
                    <Input value={gateForm.vehicleNumber} onChange={(e) => setGateForm({ ...gateForm, vehicleNumber: e.target.value.toUpperCase() })} placeholder="e.g. KA-01-AB-1234" />
                  </Field>
                  <Field label="Vendor Name">
                    <Input value={gateForm.vendorName} onChange={(e) => setGateForm({ ...gateForm, vendorName: e.target.value })} placeholder="Vendor / Contractor" />
                  </Field>
                  <Field label="Driver Name">
                    <Input value={gateForm.driverName} onChange={(e) => setGateForm({ ...gateForm, driverName: e.target.value })} placeholder="Driver full name" />
                  </Field>
                  <Field label="Driver Phone Number">
                    <Input value={gateForm.driverPhone} onChange={(e) => setGateForm({ ...gateForm, driverPhone: e.target.value.replace(/[^0-9]/g, '').slice(0, 10) })} placeholder="10-digit number" />
                  </Field>
                  <Field label="Requester Name">
                    <Input value={gateForm.requesterName} onChange={(e) => setGateForm({ ...gateForm, requesterName: e.target.value })} placeholder="Person requesting" />
                  </Field>
                  <Field label="Location">
                    <Input value={gateForm.location} onChange={(e) => setGateForm({ ...gateForm, location: e.target.value })} placeholder="Site / Yard location" />
                  </Field>
                </div>
              </div>
              <div className="flex flex-col gap-4">
                <div className="rounded-3xl border border-white/80 bg-white/80 p-6 shadow-card">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Camera className="h-5 w-5 text-safety-500" />
                      <div>
                        <p className="font-medium text-slate-900">Mandatory Live Gate Entry Photo</p>
                        <p className="text-sm text-slate-500">Capture empty {gateForm.vehicleType} at gate</p>
                      </div>
                    </div>
                    <button
                      onClick={() => openCamera('Gate Entry Photo', (img) => setEntryPhoto(img))}
                      className="rounded-full bg-ink-950 px-4 py-2 text-sm font-semibold text-white transition hover:bg-ink-900"
                    >
                      Open Camera
                    </button>
                  </div>
                  {entryPhoto ? (
                    <div className="mt-4 overflow-hidden rounded-2xl">
                      <img src={entryPhoto.dataUrl} alt="Entry" className="h-64 w-full object-cover" />
                      <div className="flex items-center justify-between bg-slate-50 px-4 py-2 text-xs text-slate-500">
                        <span>Live capture</span>
                        <span>{formatTimestamp(entryPhoto.timestamp)}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 py-10 text-center">
                      <ImageIcon className="h-6 w-6 text-slate-400" />
                      <p className="text-sm text-slate-600">No photo captured yet</p>
                      <p className="text-xs text-slate-500">Submit button disabled until captured</p>
                    </div>
                  )}
                </div>
                <button
                  onClick={submitGateEntry}
                  disabled={!canCreateGate()}
                  className="flex items-center justify-center gap-2 rounded-full bg-safety-500 px-6 py-3 text-sm font-semibold text-slate-950 transition hover:bg-safety-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Submit Gate Entry
                </button>
              </div>
            </div>
          </div>
        )}

        {view === 'detail' && activeJC && (
          <div className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="font-display text-xl font-semibold text-slate-900">{activeJC.category === 'scaffolding' ? activeJC.gateEntry?.itemDescription : activeJC.gateEntry?.vehicleNumber}</h1>
                  <StatusPill status={activeJC.status} />
                </div>
                <p className="text-sm text-slate-500">
                  {activeJC.category === 'scaffolding'
                    ? `Scaffolding • ${activeJC.gateEntry?.vendorName} • ${activeJC.gateEntry?.location}`
                    : `${activeJC.gateEntry?.vehicleType} • ${activeJC.gateEntry?.vendorName} • ${activeJC.gateEntry?.location}`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {role === 'Admin' && (
                  <button onClick={() => (adminEditing ? setAdminEditing(false) : startAdminEdit(activeJC))} className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50">
                    <Pencil className="h-4 w-4" />
                    {adminEditing ? 'Cancel Edit' : 'Edit'}
                  </button>
                )}
                <button onClick={() => setView(activeJC.category === 'scaffolding' ? 'scaffolding' : 'list')} className="rounded-full px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100">
                  Back to list
                </button>
              </div>
            </div>

            <div className="rounded-3xl border border-white/80 bg-white/80 p-4 shadow-card sm:p-6">
              <ProgressStepper status={activeJC.status} />
            </div>

            {role === 'Admin' && adminEditing && adminForm && (
              <div className="rounded-3xl border border-amber-200 bg-amber-50/70 p-6 shadow-card">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-slate-900">Admin Edit Job Card</p>
                    <p className="text-sm text-slate-500">Edit entry, pre-close, and billing details. Save to apply.</p>
                  </div>
                  <button onClick={() => saveAdminEdit(activeJC)} className="rounded-full bg-ink-950 px-5 py-2 text-sm font-semibold text-white hover:bg-ink-900">Save Changes</button>
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field label="Status / Stage">
                    <Select value={adminForm.status} onChange={(e) => setAdminForm({ ...adminForm, status: e.target.value })}>
                      <option value="PENDING_ENTRY_APPROVAL">Pending Entry Approval</option>
                      <option value="APPROVED_FOR_WORK">Approved for Work</option>
                      <option value="PENDING_PRECLOSE_APPROVAL">Pending Pre-Close Approval</option>
                      <option value="PENDING_BILLING">Pending Billing</option>
                      <option value="PENDING_BILL_VERIFICATION">Pending Bill Verification</option>
                      <option value="PENDING_FULL_CLOSE_APPROVAL">Pending Full Close</option>
                      <option value="FULLY_CLOSED">Fully Closed</option>
                    </Select>
                  </Field>
                  <Field label="Vehicle/Item Number"><Input value={adminForm.vehicleNumber} onChange={(e) => setAdminForm({ ...adminForm, vehicleNumber: e.target.value.toUpperCase() })} /></Field>
                  <Field label="Vehicle Type"><Select value={adminForm.vehicleType} onChange={(e) => setAdminForm({ ...adminForm, vehicleType: e.target.value })}>{vehicleTypes.map((v) => <option key={v} value={v}>{v}</option>)}<option value="Scaffolding">Scaffolding</option></Select></Field>
                  <Field label="Vendor Name"><Input value={adminForm.vendorName} onChange={(e) => setAdminForm({ ...adminForm, vendorName: e.target.value })} /></Field>
                  <Field label="Driver Name"><Input value={adminForm.driverName} onChange={(e) => setAdminForm({ ...adminForm, driverName: e.target.value })} /></Field>
                  <Field label="Driver Phone"><Input value={adminForm.driverPhone} onChange={(e) => setAdminForm({ ...adminForm, driverPhone: e.target.value })} /></Field>
                  <Field label="Requester Name"><Input value={adminForm.requesterName} onChange={(e) => setAdminForm({ ...adminForm, requesterName: e.target.value })} /></Field>
                  <Field label="Location"><Input value={adminForm.location} onChange={(e) => setAdminForm({ ...adminForm, location: e.target.value })} /></Field>
                  <Field label="IN Time"><Input type="datetime-local" value={adminForm.inTime} onChange={(e) => setAdminForm({ ...adminForm, inTime: e.target.value })} /></Field>
                  <Field label="OUT Time"><Input type="datetime-local" value={adminForm.outTime} onChange={(e) => setAdminForm({ ...adminForm, outTime: e.target.value })} /></Field>
                  <Field label="Work Details"><Input value={adminForm.workDetails} onChange={(e) => setAdminForm({ ...adminForm, workDetails: e.target.value })} /></Field>
                  {(activeJC.gateEntry?.vehicleType || '').toLowerCase() === 'jcb' ? (
                    <Field label="No. of Working Hours"><Input value={adminForm.workingHours} onChange={(e) => setAdminForm({ ...adminForm, workingHours: e.target.value })} placeholder="e.g. 5h 30m" /></Field>
                  ) : (
                    <Field label="No. of Trips (override)"><Input type="number" min="0" value={adminForm.tripCountOverride} onChange={(e) => setAdminForm({ ...adminForm, tripCountOverride: e.target.value })} /></Field>
                  )}
                  <Field label="Bill Received"><Select value={adminForm.billReceived} onChange={(e) => setAdminForm({ ...adminForm, billReceived: e.target.value })}><option value="Yes">Yes</option><option value="No">No</option></Select></Field>
                  <Field label="Invoice Number"><Input value={adminForm.invoiceNumber} onChange={(e) => setAdminForm({ ...adminForm, invoiceNumber: e.target.value })} /></Field>
                  <Field label="Bill Amount"><Input type="number" value={adminForm.billAmount} onChange={(e) => setAdminForm({ ...adminForm, billAmount: e.target.value })} /></Field>
                  <Field label="Inward Entry"><Input value={adminForm.inwardEntry} onChange={(e) => setAdminForm({ ...adminForm, inwardEntry: e.target.value })} /></Field>
                  <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
                    <input type="checkbox" checked={adminForm.inwardChecked} onChange={(e) => setAdminForm({ ...adminForm, inwardChecked: e.target.checked })} className="h-4 w-4 rounded border-slate-300" />
                    Cross-Checked with Inward Book
                  </label>
                  {activeJC.category === 'scaffolding' && (
                    <>
                      <Field label="Scaffolding In Date"><Input type="date" value={adminForm.inDate} onChange={(e) => setAdminForm({ ...adminForm, inDate: e.target.value })} /></Field>
                      <Field label="Scaffolding Out Date"><Input type="date" value={adminForm.outDate} onChange={(e) => setAdminForm({ ...adminForm, outDate: e.target.value })} /></Field>
                      <Field label="Vendor Phone"><Input value={adminForm.vendorPhone} onChange={(e) => setAdminForm({ ...adminForm, vendorPhone: e.target.value })} /></Field>
                      <Field label="Entry Quantity (total)"><Input type="number" min="0" value={adminForm.entryQuantity} onChange={(e) => setAdminForm({ ...adminForm, entryQuantity: e.target.value })} /></Field>
                      <Field label="Exit Quantity (total)"><Input type="number" min="0" value={adminForm.exitQuantity} onChange={(e) => setAdminForm({ ...adminForm, exitQuantity: e.target.value })} /></Field>
                      {(adminForm.items || []).length > 0 && (
                        <div className="sm:col-span-2">
                          <p className="mb-2 text-sm font-medium text-slate-800">Scaffolding Items (Entry / Exit Qty)</p>
                          <div className="grid gap-2">
                            {adminForm.items.map((it, idx) => (
                              <div key={it.name || idx} className="grid grid-cols-[1fr_110px_110px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
                                <span className="text-sm text-slate-800">{it.name}</span>
                                <Input type="number" min="0" value={it.entryQuantity ?? ''} onChange={(e) => {
                                  const next = [...adminForm.items]
                                  next[idx] = { ...next[idx], entryQuantity: e.target.value }
                                  setAdminForm({ ...adminForm, items: next })
                                }} placeholder="Entry Qty" />
                                <Input type="number" min="0" value={it.exitQuantity ?? ''} onChange={(e) => {
                                  const next = [...adminForm.items]
                                  next[idx] = { ...next[idx], exitQuantity: e.target.value }
                                  setAdminForm({ ...adminForm, items: next })
                                }} placeholder="Exit Qty" />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                  <div className="sm:col-span-2">
                    <p className="mb-2 text-sm font-medium text-slate-800">Replace Photos (optional)</p>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => openCamera('Replace Entry Photo', (img) => setAdminForm((f) => ({ ...f, entryPhoto: img })))} className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
                        {adminForm.entryPhoto ? 'Entry Photo ✓ (change)' : 'Replace Entry Photo'}
                      </button>
                      <button type="button" onClick={() => openCamera('Replace Exit Photo', (img) => setAdminForm((f) => ({ ...f, exitPhoto: img })))} className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
                        {adminForm.exitPhoto ? 'Exit Photo ✓ (change)' : 'Replace Exit Photo'}
                      </button>
                      <button type="button" onClick={() => openCamera('Replace Bill Copy', (img) => setAdminForm((f) => ({ ...f, xeroxPhoto: img })))} className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
                        {adminForm.xeroxPhoto ? 'Bill Copy ✓ (change)' : 'Replace Bill Copy'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
              <div className="flex flex-col gap-6">
                <div className="rounded-3xl border border-white/80 bg-white/80 p-6 shadow-card">
                  <div className="flex items-center gap-2">
                    <FileText className="h-5 w-5 text-safety-500" />
                    <p className="font-medium text-slate-900">{activeJC.category === 'scaffolding' ? 'Scaffolding Entry Details' : 'Gate Entry Details'}</p>
                  </div>
                  {activeJC.category === 'scaffolding' ? (
                    <div className="mt-4 flex flex-col gap-3">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div><p className="text-xs text-slate-500">In Date</p><p className="text-sm font-medium text-slate-900">{activeJC.gateEntry?.inDate || '-'}</p></div>
                        <div><p className="text-xs text-slate-500">Out Date</p><p className="text-sm font-medium text-slate-900">{activeJC.gateEntry?.outDate || '-'}</p></div>
                        <div><p className="text-xs text-slate-500">Rental Days (Auto)</p><p className="text-sm font-medium text-slate-900">{calcRentalDays(activeJC.gateEntry?.inDate, activeJC.gateEntry?.outDate)}</p></div>
                        <div><p className="text-xs text-slate-500">Vendor Name</p><p className="text-sm font-medium text-slate-900">{activeJC.gateEntry?.vendorName}</p></div>
                        <div><p className="text-xs text-slate-500">Vendor Phone Number</p><p className="text-sm font-medium text-slate-900">{activeJC.gateEntry?.vendorPhone || activeJC.gateEntry?.driverPhone || '-'}</p></div>
                        <div><p className="text-xs text-slate-500">Requester Name</p><p className="text-sm font-medium text-slate-900">{activeJC.gateEntry?.requesterName || '-'}</p></div>
                        <div className="sm:col-span-2"><p className="text-xs text-slate-500">Location</p><p className="text-sm font-medium text-slate-900">{activeJC.gateEntry?.location || '-'}</p></div>
                      </div>
                      <div className="mt-2">
                        <p className="text-xs text-slate-500 mb-2">Items</p>
                        <div className="grid gap-2">
                          {(activeJC.gateEntry?.items?.length ? activeJC.gateEntry.items : [{ name: activeJC.gateEntry?.itemDescription, entryQuantity: activeJC.gateEntry?.entryQuantity, exitQuantity: activeJC.gateEntry?.exitQuantity }]).map((it, idx) => (
                            <div key={idx} className="grid grid-cols-[1fr_100px_100px] gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
                              <span className="font-medium text-slate-800">{it.name}</span>
                              <span className="text-slate-600">IN: {it.entryQuantity ?? 0}</span>
                              <span className="text-slate-600">OUT: {it.exitQuantity ?? 0}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <div><p className="text-xs text-slate-500">IN Time</p><p className="text-sm font-medium text-slate-900">{formatTimestamp(activeJC.gateEntry?.inTime)}</p></div>
                      <div><p className="text-xs text-slate-500">Vehicle Type</p><p className="text-sm font-medium text-slate-900">{activeJC.gateEntry?.vehicleType}</p></div>
                      <div><p className="text-xs text-slate-500">Vendor Name</p><p className="text-sm font-medium text-slate-900">{activeJC.gateEntry?.vendorName}</p></div>
                      <div><p className="text-xs text-slate-500">Requester Name</p><p className="text-sm font-medium text-slate-900">{activeJC.gateEntry?.requesterName}</p></div>
                      <div><p className="text-xs text-slate-500">Driver Name</p><p className="text-sm font-medium text-slate-900">{activeJC.gateEntry?.driverName}</p></div>
                      <div><p className="text-xs text-slate-500">Driver Phone</p><p className="text-sm font-medium text-slate-900">{activeJC.gateEntry?.driverPhone}</p></div>
                      <div className="sm:col-span-2"><p className="text-xs text-slate-500">Location</p><p className="text-sm font-medium text-slate-900">{activeJC.gateEntry?.location}</p></div>
                    </div>
                  )}
                  {activeJC.gateEntry?.entryPhoto && (
                    <div className="mt-4 overflow-hidden rounded-2xl">
                      <img src={activeJC.gateEntry.entryPhoto.dataUrl} alt="Gate entry" className="h-64 w-full object-cover" />
                      <div className="flex items-center justify-between bg-slate-50 px-4 py-2 text-xs text-slate-500">
                        <span>{activeJC.category === 'scaffolding' ? 'Scaffolding Entry Photo' : 'Live Gate Entry Photo'}</span>
                        <span>{formatTimestamp(activeJC.gateEntry.entryPhoto.timestamp)}</span>
                      </div>
                    </div>
                  )}
                </div>

                {((role === 'Devaraj' || role === 'Admin') && activeJC.status === 'PENDING_ENTRY_APPROVAL') && (
                  <div className="rounded-3xl border border-amber-200 bg-amber-50/80 p-6 shadow-card">
                    <div className="flex items-center gap-2">
                      <UserCog className="h-5 w-5 text-amber-700" />
                      <p className="font-medium text-slate-900">Stage 2: Entry Approval</p>
                    </div>
                    <p className="mt-1 text-sm text-slate-600">Review gate entry details and live photo before approving.</p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button onClick={() => approveEntry(activeJC.id)} className="flex items-center gap-2 rounded-full bg-emerald-500 px-5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-400">
                        <CheckCircle2 className="h-4 w-4" />
                        Approve Gate Entry
                      </button>
                      <button onClick={() => rejectEntry(activeJC.id)} className="flex items-center gap-2 rounded-full bg-white px-5 py-2 text-sm font-semibold text-rose-600 ring-1 ring-rose-200 transition hover:bg-rose-50">
                        <XCircle className="h-4 w-4" />
                        Reject
                      </button>
                    </div>
                  </div>
                )}

                {activeJC.status === 'APPROVED_FOR_WORK' && (role === 'Security' || role === 'Admin' || role === 'Sharath') && (
                  <div className="rounded-3xl border border-white/80 bg-white/80 p-6 shadow-card">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Truck className="h-5 w-5 text-safety-500" />
                        <p className="font-medium text-slate-900">Stage 3: Trips & Pre-Close</p>
                      </div>
                      <StatusPill status={activeJC.status} />
                    </div>
                    {activeJC.category === 'scaffolding' ? (
                      <div className="mt-4 flex flex-col gap-4">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label="Out Date">
                            <Input type="date" value={scafExitForm.outDate} onChange={(e) => setScafExitForm({ ...scafExitForm, outDate: e.target.value })} />
                          </Field>
                          <Field label="Rental Days (Auto)">
                            <Input value={String(calcRentalDays(activeJC.gateEntry?.inDate, scafExitForm.outDate))} readOnly />
                          </Field>
                        </div>
                        <div>
                          <p className="text-sm font-medium text-slate-800 mb-2">Item Quantities (Exit)</p>
                          <div className="grid gap-3">
                            {(scafExitForm.items || []).map((it, idx) => (
                              <div key={it.name} className="grid grid-cols-[1fr_120px_120px] items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                                <span className="text-sm text-slate-800">{it.name}</span>
                                <span className="text-xs text-slate-500">IN: {it.entryQuantity ?? 0}</span>
                                <Input type="number" min="0" value={it.exitQuantity} onChange={(e) => {
                                  const next = [...scafExitForm.items]
                                  next[idx] = { ...next[idx], exitQuantity: e.target.value }
                                  setScafExitForm({ ...scafExitForm, items: next })
                                }} placeholder="Exit Qty" />
                              </div>
                            ))}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-slate-300 p-4">
                          <div className="flex items-center gap-2">
                            <Camera className="h-5 w-5 text-safety-500" />
                            <div>
                              <p className="text-sm font-medium text-slate-900">Mandatory Exit Photo</p>
                              <p className="text-xs text-slate-500">Capture/upload exit photo (approval mandatory)</p>
                            </div>
                          </div>
                          <button onClick={() => openCamera('Scaffolding Exit Photo', (img) => setExitPhoto(img))} className="rounded-full bg-ink-950 px-4 py-2 text-sm font-semibold text-white transition hover:bg-ink-900">Open Camera</button>
                        </div>
                        {exitPhoto && (
                          <div className="overflow-hidden rounded-2xl">
                            <img src={exitPhoto.dataUrl} alt="Exit" className="h-48 w-full object-cover" />
                            <div className="flex items-center justify-between bg-slate-50 px-4 py-2 text-xs text-slate-500">
                              <span>Exit photo</span>
                              <span>{formatTimestamp(exitPhoto.timestamp)}</span>
                            </div>
                          </div>
                        )}
                        <button onClick={() => submitPreClose(activeJC)} disabled={!canPreClose(activeJC)} className="flex items-center justify-center gap-2 rounded-full bg-safety-500 px-5 py-2 text-sm font-semibold text-slate-950 transition hover:bg-safety-400 disabled:cursor-not-allowed disabled:opacity-50">
                          <CheckCircle2 className="h-4 w-4" />
                          Submit Exit (Pre-Close)
                        </button>
                      </div>
                    ) : activeJC.gateEntry?.vehicleType === 'Tractor' ? (
                      <div className="mt-4 flex flex-col gap-4">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label="Material Type">
                            <Select value={tripForm.materialType} onChange={(e) => setTripForm({ ...tripForm, materialType: e.target.value })}>
                              {materials.map((m) => (
                                <option key={m} value={m}>{m}</option>
                              ))}
                            </Select>
                          </Field>
                          <Field label="Movement">
                            <div className="flex items-center gap-2 rounded-full bg-slate-100 p-1">
                              {['Inside', 'Outside'].map((mv) => (
                                <button key={mv} onClick={() => setTripForm({ ...tripForm, movement: mv })} className={`flex-1 rounded-full px-3 py-1.5 text-sm transition ${tripForm.movement === mv ? 'bg-ink-950 text-white' : 'text-slate-600'}`}>{mv}</button>
                              ))}
                            </div>
                          </Field>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-slate-300 p-4">
                          <div className="flex items-center gap-2">
                            <Camera className="h-5 w-5 text-safety-500" />
                            <div>
                              <p className="text-sm font-medium text-slate-900">Live Trip Photo (mandatory per trip)</p>
                              <p className="text-xs text-slate-500">Capture loaded tractor at gate</p>
                            </div>
                          </div>
                          <button onClick={() => openCamera('Trip Photo', (img) => setTripPhoto(img))} className="rounded-full bg-ink-950 px-4 py-2 text-sm font-semibold text-white transition hover:bg-ink-900">Open Camera</button>
                        </div>
                        {tripPhoto && (
                          <div className="overflow-hidden rounded-2xl">
                            <img src={tripPhoto.dataUrl} alt="Trip" className="h-48 w-full object-cover" />
                            <div className="flex items-center justify-between bg-slate-50 px-4 py-2 text-xs text-slate-500">
                              <span>Trip photo</span>
                              <span>{formatTimestamp(tripPhoto.timestamp)}</span>
                            </div>
                          </div>
                        )}
                        <button onClick={() => addTrip(activeJC)} disabled={!canAddTrip(activeJC)} className="flex items-center justify-center gap-2 rounded-full bg-sky-500 px-5 py-2 text-sm font-semibold text-white transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50">
                          <Plus className="h-4 w-4" /> Add Trip
                        </button>
                        <div className="border-t border-slate-200 pt-4">
                          <div className="flex items-center justify-between">
                            <p className="font-medium text-slate-900">Pre-Close</p>
                            <p className="text-sm text-slate-500">Total Loads: {(activeJC.trips || []).length}</p>
                          </div>
                          <div className="mt-3 grid gap-3 sm:grid-cols-2">
                            <Field label="OUT Time"><Input value={formatTimestamp(preCloseForm.outTime)} readOnly /></Field>
                          </div>
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-slate-300 p-4">
                            <div className="flex items-center gap-2">
                              <Camera className="h-5 w-5 text-safety-500" />
                              <div>
                                <p className="text-sm font-medium text-slate-900">Live Exit Photo (mandatory)</p>
                                <p className="text-xs text-slate-500">Capture exit/gate photo</p>
                              </div>
                            </div>
                            <button onClick={() => openCamera('Exit Photo', (img) => setExitPhoto(img))} className="rounded-full bg-ink-950 px-4 py-2 text-sm font-semibold text-white transition hover:bg-ink-900">Open Camera</button>
                          </div>
                          {exitPhoto && (
                            <div className="mt-3 overflow-hidden rounded-2xl">
                              <img src={exitPhoto.dataUrl} alt="Exit" className="h-48 w-full object-cover" />
                              <div className="flex items-center justify-between bg-slate-50 px-4 py-2 text-xs text-slate-500">
                                <span>Exit photo</span><span>{formatTimestamp(exitPhoto.timestamp)}</span>
                              </div>
                            </div>
                          )}
                          <button onClick={() => submitPreClose(activeJC)} disabled={!canPreClose(activeJC)} className="mt-4 flex items-center justify-center gap-2 rounded-full bg-safety-500 px-5 py-2 text-sm font-semibold text-slate-950 transition hover:bg-safety-400 disabled:cursor-not-allowed disabled:opacity-50">
                            <CheckCircle2 className="h-4 w-4" /> Pre-Close Job Card
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-4 flex flex-col gap-4">
                        <Field label="Work Details / Description">
                          <Textarea rows={4} value={preCloseForm.workDetails} onChange={(e) => setPreCloseForm({ ...preCloseForm, workDetails: e.target.value })} placeholder={`Describe work done (${activeJC.gateEntry?.vehicleType || 'JCB/Crane'})`} />
                        </Field>
                        <Field label="Exit Time"><Input value={formatTimestamp(preCloseForm.outTime)} readOnly /></Field>
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-slate-300 p-4">
                          <div className="flex items-center gap-2">
                            <Camera className="h-5 w-5 text-safety-500" />
                            <div>
                              <p className="text-sm font-medium text-slate-900">Live Work/Exit Photo (mandatory)</p>
                              <p className="text-xs text-slate-500">Capture at exit</p>
                            </div>
                          </div>
                          <button onClick={() => openCamera('Work/Exit Photo', (img) => setExitPhoto(img))} className="rounded-full bg-ink-950 px-4 py-2 text-sm font-semibold text-white transition hover:bg-ink-900">Open Camera</button>
                        </div>
                        {exitPhoto && (
                          <div className="overflow-hidden rounded-2xl">
                            <img src={exitPhoto.dataUrl} alt="Exit" className="h-48 w-full object-cover" />
                            <div className="flex items-center justify-between bg-slate-50 px-4 py-2 text-xs text-slate-500">
                              <span>Exit photo</span><span>{formatTimestamp(exitPhoto.timestamp)}</span>
                            </div>
                          </div>
                        )}
                        <button onClick={() => submitPreClose(activeJC)} disabled={!canPreClose(activeJC)} className="flex items-center justify-center gap-2 rounded-full bg-safety-500 px-5 py-2 text-sm font-semibold text-slate-950 transition hover:bg-safety-400 disabled:cursor-not-allowed disabled:opacity-50">
                          <CheckCircle2 className="h-4 w-4" /> Pre-Close Job Card
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {((role === 'Devaraj' || role === 'Admin') && activeJC.status === 'PENDING_PRECLOSE_APPROVAL') && (
                  <div class="rounded-3xl border border-violet-200 bg-violet-50/80 p-6 shadow-card">
                    <div class="flex items-center gap-2">
                      <UserCog class="h-5 w-5 text-violet-700" />
                      <p class="font-medium text-slate-900">Stage 4: Pre-Close Approval</p>
                    </div>
                    <p class="mt-1 text-sm text-slate-600">Inspect trips, photos, exit time and totals before approving. Edit No. of Working Hours for JCB, or No. of Trips for other vehicles.</p>

                    <div class="mt-4 grid gap-4 sm:grid-cols-2">
                      <div class="rounded-2xl bg-white/80 p-4 ring-1 ring-violet-100">
                        <p class="text-xs text-slate-500">IN Time</p>
                        <p class="text-sm font-medium text-slate-900">{formatTimestamp(activeJC.gateEntry?.inTime)}</p>
                      </div>
                      <div class="rounded-2xl bg-white/80 p-4 ring-1 ring-violet-100">
                        <p class="text-xs text-slate-500">OUT Time</p>
                        <p class="text-sm font-medium text-slate-900">{formatTimestamp(activeJC.preClose?.outTime)}</p>
                      </div>

                      {(activeJC.gateEntry?.vehicleType || '').toLowerCase() === 'jcb' ? (
                        <Field label="No. of Working Hours (editable)">
                          <Input value={preCloseEdit.workingHours} onChange={(e) => setPreCloseEdit({ ...preCloseEdit, workingHours: e.target.value })} placeholder="e.g. 5h 30m" />
                        </Field>
                      ) : (
                        <Field label="No. of Trips (editable)">
                          <Input type="number" min="0" value={preCloseEdit.tripCount} onChange={(e) => setPreCloseEdit({ ...preCloseEdit, tripCount: e.target.value })} placeholder="0" />
                        </Field>
                      )}
                    </div>

                    <div class="mt-4 flex flex-wrap gap-2">
                      <button onClick={() => approvePreClose(activeJC.id)} class="flex items-center gap-2 rounded-full bg-emerald-500 px-5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-400">
                        <CheckCircle2 class="h-4 w-4" />
                        Save & Approve Pre-Close
                      </button>
                      <button onClick={() => rejectPreClose(activeJC.id)} class="flex items-center gap-2 rounded-full bg-white px-5 py-2 text-sm font-semibold text-rose-600 ring-1 ring-rose-200 transition hover:bg-rose-50">
                        <XCircle class="h-4 w-4" />
                        Reject
                      </button>
                    </div>
                  </div>
                )}

                {((role === 'Sharath' || role === 'Admin') && activeJC.status === 'PENDING_BILLING') && (
                  <div class="rounded-3xl border border-white/80 bg-white/80 p-6 shadow-card">
                    <div class="flex items-center justify-between">
                      <div class="flex items-center gap-2">
                        <ShoppingBag class="h-5 w-5 text-safety-500" />
                        <p class="font-medium text-slate-900">Stage 5: Purchase & Bill Upload</p>
                      </div>
                      <StatusPill status={activeJC.status} />
                    </div>
                    <div class="mt-4 grid gap-4 sm:grid-cols-2">
                      <Field label="Bill / Invoice Received at Gate">
                        <Select value={billForm.billReceived} onChange={(e) => setBillForm({ ...billForm, billReceived: e.target.value })}>
                          <option value="Yes">Yes</option>
                          <option value="No">No</option>
                        </Select>
                      </Field>
                      <Field label="Invoice Number">
                        <Input value={billForm.invoiceNumber} onChange={(e) => setBillForm({ ...billForm, invoiceNumber: e.target.value })} placeholder="INV-XXXX" />
                      </Field>
                      <Field label="Bill Amount (₹)">
                        <Input type="number" value={billForm.billAmount} onChange={(e) => setBillForm({ ...billForm, billAmount: e.target.value })} placeholder="0.00" />
                      </Field>
                    </div>
                    <div class="mt-4 flex flex-col gap-3">
                      <label class="flex items-start gap-3 rounded-2xl border border-slate-200 p-4">
                        <input type="checkbox" checked={billForm.inwardChecked} onChange={(e) => setBillForm({ ...billForm, inwardChecked: e.target.checked })} class="mt-1 h-4 w-4 rounded border-slate-300 text-safety-500 focus:ring-safety-400" />
                        <div>
                          <p class="text-sm font-medium text-slate-900">Cross-Checked (C/S) with Inward Book</p>
                          <p class="text-xs text-slate-500">Mandatory checkbox</p>
                        </div>
                      </label>
                      <Field label="Inward Book Entry/Page No.">
                        <Input value={billForm.inwardEntry} onChange={(e) => setBillForm({ ...billForm, inwardEntry: e.target.value })} placeholder="IB-XX / Page 12" />
                      </Field>
                    </div>
                    <div class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-slate-300 p-4">
                      <div class="flex items-center gap-2">
                        <Receipt class="h-5 w-5 text-safety-500" />
                        <div>
                          <p class="text-sm font-medium text-slate-900">Attach Xerox / Invoice Copy (mandatory)</p>
                          <p class="text-xs text-slate-500">Camera capture or file upload</p>
                        </div>
                      </div>
                      <button onClick={() => openCamera('Xerox / Invoice Copy', (img) => setXeroxPhoto(img))} class="rounded-full bg-ink-950 px-4 py-2 text-sm font-semibold text-white transition hover:bg-ink-900">
                        Open Camera
                      </button>
                    </div>
                    {xeroxPhoto && (
                      <div class="mt-3 overflow-hidden rounded-2xl">
                        <img src={xeroxPhoto.dataUrl} alt="Xerox" class="h-48 w-full object-cover" />
                        <div class="flex items-center justify-between bg-slate-50 px-4 py-2 text-xs text-slate-500">
                          <span>Xerox/Invoice</span>
                          <span>{formatTimestamp(xeroxPhoto.timestamp)}</span>
                        </div>
                      </div>
                    )}
                    <button onClick={() => submitBilling(activeJC)} disabled={!canSubmitBilling(activeJC)} class="mt-4 flex items-center justify-center gap-2 rounded-full bg-safety-500 px-5 py-2 text-sm font-semibold text-slate-950 transition hover:bg-safety-400 disabled:cursor-not-allowed disabled:opacity-50">
                      <CheckCircle2 class="h-4 w-4" />
                      Submit Bill & Close Inward Trip
                    </button>
                  </div>
                )}

                {((role === 'Devaraj' || role === 'Admin') && activeJC.status === 'PENDING_BILL_VERIFICATION') && (
                  <div class="rounded-3xl border border-indigo-200 bg-indigo-50/80 p-6 shadow-card">
                    <div class="flex items-center gap-2">
                      <ShieldCheck class="h-5 w-5 text-indigo-700" />
                      <p class="font-medium text-slate-900">Stage 6: Bill Verification &amp; Pre-Close Details</p>
                    </div>
                    <p class="mt-1 text-sm text-slate-600">Review pre-close details and verify uploaded bill details in one place before passing. Admin can edit details before verification.</p>

                    {activeJC.preClose && (
                      <div class="mt-4 rounded-2xl border border-indigo-100 bg-white/80 p-4">
                        <div class="flex items-center gap-2">
                          <Clock class="h-4 w-4 text-safety-500" />
                          <p class="text-sm font-semibold text-slate-900">Pre-Close Details</p>
                        </div>
                        {renderPreCloseDetailsBody()}
                      </div>
                    )}

                    <div class="mt-5 border-t border-indigo-200 pt-5">
                      <div class="flex items-center gap-2">
                        <Receipt class="h-4 w-4 text-indigo-700" />
                        <p class="text-sm font-semibold text-slate-900">Bill Verification</p>
                      </div>
                      <div class="mt-4 grid gap-4 sm:grid-cols-2">
                        <Field label="Bill / Invoice Received">
                          <Select value={billEditForm.billReceived} onChange={(e) => setBillEditForm({ ...billEditForm, billReceived: e.target.value })}>
                            <option value="Yes">Yes</option>
                            <option value="No">No</option>
                          </Select>
                        </Field>
                        <Field label="Invoice Number">
                          <Input value={billEditForm.invoiceNumber} onChange={(e) => setBillEditForm({ ...billEditForm, invoiceNumber: e.target.value })} placeholder="INV-XXXX" />
                        </Field>
                        <Field label="Bill Amount (₹)">
                          <Input type="number" value={billEditForm.billAmount} onChange={(e) => setBillEditForm({ ...billEditForm, billAmount: e.target.value })} placeholder="0.00" />
                        </Field>
                        <Field label="Inward Book Entry/Page No.">
                          <Input value={billEditForm.inwardEntry} onChange={(e) => setBillEditForm({ ...billEditForm, inwardEntry: e.target.value })} placeholder="IB-XX / Page 12" />
                        </Field>
                      </div>
                      <label class="mt-4 flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4">
                        <input type="checkbox" checked={billEditForm.inwardChecked} onChange={(e) => setBillEditForm({ ...billEditForm, inwardChecked: e.target.checked })} class="mt-1 h-4 w-4 rounded border-slate-300 text-safety-500 focus:ring-safety-400" />
                        <div>
                          <p class="text-sm font-medium text-slate-900">Cross-Checked (C/S) with Inward Book</p>
                          <p class="text-xs text-slate-500">Mandatory</p>
                        </div>
                      </label>
                      {activeJC.billing?.xeroxPhoto && (
                        <div class="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                          <button type="button" onClick={() => openImage(activeJC.billing.xeroxPhoto.dataUrl)} class="block w-full">
                            <img src={activeJC.billing.xeroxPhoto.dataUrl} alt="Bill copy" class="h-48 w-full object-cover cursor-pointer transition hover:opacity-95" />
                          </button>
                          <div class="flex items-center justify-between bg-slate-50 px-4 py-2 text-xs text-slate-500">
                            <span>Uploaded Bill Copy</span>
                            <div class="flex items-center gap-3">
                              <span>{formatTimestamp(activeJC.billing.xeroxPhoto.timestamp)}</span>
                              <button type="button" onClick={() => openImage(activeJC.billing.xeroxPhoto.dataUrl)} class="font-medium text-safety-600 hover:text-safety-700">Open</button>
                            </div>
                          </div>
                        </div>
                      )}
                      <div class="mt-4 flex flex-wrap gap-2">
                        <button onClick={() => updateBillAsDevaraj(activeJC)} class="flex items-center gap-2 rounded-full bg-amber-500 px-5 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-400">
                          <FileText class="h-4 w-4" />
                          Update Bill Details
                        </button>
                        <button onClick={() => verifyBill(activeJC.id)} class="flex items-center gap-2 rounded-full bg-emerald-500 px-5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-400">
                          <CheckCircle2 class="h-4 w-4" />
                          Bill Verified and Passed
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {((role === 'Devaraj' || role === 'Admin') && activeJC.status === 'PENDING_FULL_CLOSE_APPROVAL') && (
                  <div class="rounded-3xl border border-fuchsia-200 bg-fuchsia-50/80 p-6 shadow-card">
                    <div class="flex items-center gap-2">
                      <UserCog class="h-5 w-5 text-fuchsia-700" />
                      <p class="font-medium text-slate-900">Stage 7: Full Closure Approval</p>
                    </div>
                    <p class="mt-1 text-sm text-slate-600">Review bill, inward book, xerox copy and trip photos before final closure. You can edit bill details below.</p>
                    <div class="mt-4 grid gap-4 sm:grid-cols-2">
                      <Field label="Bill / Invoice Received">
                        <Select value={billEditForm.billReceived} onChange={(e) => setBillEditForm({ ...billEditForm, billReceived: e.target.value })}>
                          <option value="Yes">Yes</option>
                          <option value="No">No</option>
                        </Select>
                      </Field>
                      <Field label="Invoice Number">
                        <Input value={billEditForm.invoiceNumber} onChange={(e) => setBillEditForm({ ...billEditForm, invoiceNumber: e.target.value })} placeholder="INV-XXXX" />
                      </Field>
                      <Field label="Bill Amount (₹)">
                        <Input type="number" value={billEditForm.billAmount} onChange={(e) => setBillEditForm({ ...billEditForm, billAmount: e.target.value })} placeholder="0.00" />
                      </Field>
                    </div>
                    <div class="mt-4 flex flex-col gap-3">
                      <label class="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4">
                        <input type="checkbox" checked={billEditForm.inwardChecked} onChange={(e) => setBillEditForm({ ...billEditForm, inwardChecked: e.target.checked })} class="mt-1 h-4 w-4 rounded border-slate-300 text-safety-500 focus:ring-safety-400" />
                        <div>
                          <p class="text-sm font-medium text-slate-900">Cross-Checked (C/S) with Inward Book</p>
                          <p class="text-xs text-slate-500">Mandatory</p>
                        </div>
                      </label>
                      <Field label="Inward Book Entry/Page No.">
                        <Input value={billEditForm.inwardEntry} onChange={(e) => setBillEditForm({ ...billEditForm, inwardEntry: e.target.value })} placeholder="IB-XX / Page 12" />
                      </Field>
                    </div>
                    <div class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-slate-300 bg-white p-4">
                      <div class="flex items-center gap-2">
                        <Receipt class="h-5 w-5 text-safety-500" />
                        <div>
                          <p class="text-sm font-medium text-slate-900">Update Xerox / Invoice Copy (optional)</p>
                          <p class="text-xs text-slate-500">Upload from gallery or camera</p>
                        </div>
                      </div>
                      <button onClick={() => openCamera('Update Xerox / Invoice Copy', (img) => setBillEditPhoto(img))} class="rounded-full bg-ink-950 px-4 py-2 text-sm font-semibold text-white transition hover:bg-ink-900">
                        Upload Photo
                      </button>
                    </div>
                    {billEditPhoto && (
                      <div class="mt-3 overflow-hidden rounded-2xl">
                        <img src={billEditPhoto.dataUrl} alt="Xerox" class="h-48 w-full object-cover" />
                        <div class="flex items-center justify-between bg-slate-50 px-4 py-2 text-xs text-slate-500">
                          <span>New Xerox/Invoice</span>
                          <span>{formatTimestamp(billEditPhoto.timestamp)}</span>
                        </div>
                      </div>
                    )}
                    <div class="mt-4 flex flex-wrap gap-2">
                      <button onClick={() => updateBillAsDevaraj(activeJC)} class="flex items-center gap-2 rounded-full bg-amber-500 px-5 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-400">
                        <FileText class="h-4 w-4" />
                        Update Bill Details
                      </button>
                      <button onClick={() => approveFullClose(activeJC.id)} class="flex items-center gap-2 rounded-full bg-emerald-500 px-5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-400">
                        <CheckCircle2 class="h-4 w-4" />
                        Approve Full Closure
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div class="flex flex-col gap-6">
                <div class="rounded-3xl border border-white/80 bg-white/80 p-6 shadow-card">
                  <div class="flex items-center gap-2">
                    <ClipboardList class="h-5 w-5 text-safety-500" />
                    <p class="font-medium text-slate-900">Trip Photo Gallery</p>
                  </div>
                  {(activeJC.trips || []).length === 0 ? (
                    <div class="mt-4 flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 py-8 text-center">
                      <ImageIcon class="h-6 w-6 text-slate-400" />
                      <p class="text-sm text-slate-600">No trips logged yet</p>
                      <p class="text-xs text-slate-500">Trips appear here after Security logs them</p>
                    </div>
                  ) : (
                    <div class="mt-4 grid gap-3 sm:grid-cols-2">
                      {(activeJC.trips || []).map ( (trip) => (
                        <div key={trip.id} class="overflow-hidden rounded-2xl border border-slate-200">
                          <img src={trip.photo?.dataUrl} alt={`Trip ${trip.tripNumber}`} class="h-40 w-full object-cover" />
                          <div class="flex flex-col gap-1 p-3">
                            <div class="flex items-center justify-between">
                              <p class="text-sm font-medium text-slate-900">Trip #{trip.tripNumber}</p>
                              <span class="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{trip.movement}</span>
                            </div>
                            <p class="text-xs text-slate-500">{trip.materialType}</p>
                            <p class="text-xs text-slate-500">{formatTimestamp(trip.timestamp)}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {activeJC.preClose && !((role === 'Devaraj' || role === 'Admin') && activeJC.status === 'PENDING_BILL_VERIFICATION') && (
                  <div class="rounded-3xl border border-white/80 bg-white/80 p-6 shadow-card">
                    <div class="flex items-center gap-2">
                      <Clock class="h-5 w-5 text-safety-500" />
                      <p class="font-medium text-slate-900">Pre-Close Details</p>
                    </div>
                    {renderPreCloseDetailsBody()}
                  </div>
                )}

                {activeJC.billing && (
                  <div class="rounded-3xl border border-white/80 bg-white/80 p-6 shadow-card">
                    <div class="flex items-center gap-2">
                      <Receipt class="h-5 w-5 text-safety-500" />
                      <p class="font-medium text-slate-900">Billing Details</p>
                    </div>
                    <div class="mt-4 grid gap-3 sm:grid-cols-2">
                      <div>
                        <p class="text-xs text-slate-500">Bill Received</p>
                        <p class="text-sm font-medium text-slate-900">{activeJC.billing.billReceived}</p>
                      </div>
                      <div>
                        <p class="text-xs text-slate-500">Invoice Number</p>
                        <p class="text-sm font-medium text-slate-900">{activeJC.billing.invoiceNumber}</p>
                      </div>
                      <div>
                        <p class="text-xs text-slate-500">Bill Amount</p>
                        <p class="text-sm font-medium text-slate-900">₹ {activeJC.billing.billAmount}</p>
                      </div>
                      <div>
                        <p class="text-xs text-slate-500">Inward Checked</p>
                        <p class="text-sm font-medium text-slate-900">{activeJC.billing.inwardChecked ? 'Yes' : 'No'}</p>
                      </div>
                      <div class="sm:col-span-2">
                        <p class="text-xs text-slate-500">Inward Book Entry/Page No.</p>
                        <p class="text-sm font-medium text-slate-900">{activeJC.billing.inwardEntry}</p>
                      </div>
                      <div>
                        <p class="text-xs text-slate-500">Submitted By</p>
                        <p class="text-sm font-medium text-slate-900">{activeJC.billing.submittedBy}</p>
                      </div>
                      <div>
                        <p class="text-xs text-slate-500">Submitted At</p>
                        <p class="text-sm font-medium text-slate-900">{formatTimestamp(activeJC.billing.submittedAt)}</p>
                      </div>
                    </div>
                    {(activeJC.billing.billEdits || []).length > 0 && (
                      <div class="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                        <p class="text-sm font-medium text-slate-900">Bill Edit History</p>
                        <div class="mt-2 flex flex-col gap-2">
                          {(activeJC.billing.billEdits || []).slice().reverse().map((edit, idx) => (
                            <div key={idx} class="text-sm text-slate-700">
                              <p class="font-medium">Edited by {edit.editedBy} • {formatTimestamp(edit.editedAt)}</p>
                              {(edit.changes || []).length > 0 ? (
                                <ul class="mt-1 list-disc pl-5 text-xs text-slate-600">
                                  {edit.changes.map((c, cidx) => (
                                    <li key={cidx}>{c.field}: {c.from || '-'} → {c.to || '-'}</li>
                                  ))}
                                </ul>
                              ) : (
                                <p class="text-xs text-slate-600">Bill details updated</p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {activeJC.billing.xeroxPhoto && (
                      <div class="mt-4 overflow-hidden rounded-2xl border border-slate-200">
                        <button type="button" onClick={() => openImage(activeJC.billing.xeroxPhoto.dataUrl)} className="block w-full">
                          <img src={activeJC.billing.xeroxPhoto.dataUrl} alt="Xerox" class="h-56 w-full object-cover cursor-pointer hover:opacity-95 transition" />
                        </button>
                        <div class="flex items-center justify-between bg-slate-50 px-4 py-2 text-xs text-slate-500">
                          <span>Xerox / Invoice Copy</span>
                          <div className="flex items-center gap-3">
                            <span>{formatTimestamp(activeJC.billing.xeroxPhoto.timestamp)}</span>
                            <button type="button" onClick={() => openImage(activeJC.billing.xeroxPhoto.dataUrl)} className="font-medium text-safety-600 hover:text-safety-700">Open</button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div class="rounded-3xl border border-white/80 bg-white/80 p-6 shadow-card">
                  <div class="flex items-center gap-2">
                    <BookOpen class="h-5 w-5 text-safety-500" />
                    <p class="font-medium text-slate-900">Audit Trail</p>
                  </div>
                  <div class="mt-4 flex flex-col gap-3">
                    {(activeJC.audit || []).slice().reverse().map((a, idx) => (
                      <div key={idx} class="flex items-start gap-3">
                        <div class="mt-1 h-2 w-2 rounded-full bg-safety-400" />
                        <div>
                          <p class="text-sm font-medium text-slate-900">{a.action.replace(/_/g, ' ')}</p>
                          <p class="text-xs text-slate-500">
                            {a.byRole} • {formatTimestamp(a.at)} {a.note ? `• ${a.note}` : ''}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {role === 'Admin' && (
                  <div className="rounded-3xl border border-rose-200 bg-rose-50/60 p-4">
                    <button onClick={() => deleteJobCard(activeJC)} className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-rose-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-rose-500">
                      <Trash2 className="h-4 w-4" />
                      Delete Job Card
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      <CameraModal
        open={camera.open}
        title={camera.title}
        onClose={() => setCamera({ open: false, title: '', onCapture: null })}
        onCapture={(img) => {
          if (camera.onCapture) camera.onCapture(img)
        }}
      />
    </div>
  )
}
