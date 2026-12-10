
import { useEffect, useState } from 'react'
import {
  Search, Plus, Send, Clock, Mail, Inbox, Settings, LogOut,
  RefreshCw, X, CalendarDays, User, ChevronRight, AlertCircle,
  CheckCircle2, Loader2, Link2, Trash2,
  Paperclip, ArrowLeft, FileText
} from 'lucide-react'
import './App.css'
import RichTextEditor from './components/RichTextEditor'
import DOMPurify from 'dompurify'

const API = 'http://localhost:8000'

const MAX_ATTACHMENTS = 10
const MAX_FILE_SIZE = 10 * 1024 * 1024

const ALLOWED_ATTACHMENT_EXTENSIONS = [
  '.pdf', '.doc', '.docx', '.xls', '.xlsx',
  '.csv', '.txt', '.png', '.jpg', '.jpeg'
]

type Email = {
  id: string
  toEmail: string
  subject: string
  body: string
  scheduledAt: string
  sentAt?: string | null
  status: string
  attachments?: {
    filename: string
    originalName: string
    path: string
    mimetype: string
    size: number
  }[]
  senderAccount?: { email: string; displayName?: string }
}

type Sender = {
  id: string
  email: string
  displayName?: string
  hourlyLimit: number
  minDelayMs: number
  isActive: boolean
}

type UserData = {
  id: string
  name?: string
  email?: string
  picture?: string
  avatar?: string
}

function App() {
  const [user, setUser] = useState<UserData | null>(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<'scheduled' | 'sent'>('scheduled')
  const [emails, setEmails] = useState<Email[]>([])
  const [senders, setSenders] = useState<Sender[]>([])
  const [selected, setSelected] = useState<Email | null>(null)

  const [compose, setCompose] = useState(false)
  const [settings, setSettings] = useState(false)

  const [recipients, setRecipients] = useState('')
  const [attachments, setAttachments] = useState<File[]>([])
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [scheduleAt, setScheduleAt] = useState('')
  const [senderId, setSenderId] = useState('')
  const [hourlyLimit, setHourlyLimit] = useState(100)
  const [minDelayMs, setMinDelayMs] = useState(2000)

  const [newSender, setNewSender] = useState('')
  const [slackConnected, setSlackConnected] = useState(false)
  const [search, setSearch] = useState('')
  const [searchResults, setSearchResults] = useState<Email[]>([])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  async function request(path: string, options: RequestInit = {}) {
    const isFormData = options.body instanceof FormData

    const response = await fetch(`${API}${path}`, {
      ...options,
      credentials: 'include',
      headers: {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...(options.headers || {}),
      },
    })

    const result = await response.json().catch(() => ({}))

    if (!response.ok || result.success === false) {
      throw new Error(
        result.message || result.error || `Request failed (${response.status})`
      )
    }

    return result
  }

  async function downloadAttachment(
    emailId: string,
    attachmentIndex: number,
    fileName: string
  ) {
    try {
      setError('')

      const response = await fetch(
        `${API}/api/emails/${emailId}/attachments/${attachmentIndex}`,
        { credentials: 'include' }
      )

      if (!response.ok) {
        throw new Error('Could not download this attachment.')
      }

      const blob = await response.blob()
      const objectUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')

      link.href = objectUrl
      link.download = fileName
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(objectUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed.')
    }
  }

  function formatAttachmentSize(bytes: number) {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  async function loadEmails(which = tab) {
    const result = await request(`/api/emails/${which}?page=1&limit=100`)
    setEmails(result.data?.emails || result.data || [])
  }

  async function performSearch(query: string, selectedTab = tab) {
    if (!query.trim()) {
      setSearchResults([])
      return
    }

    try {
      const status = selectedTab === 'scheduled' ? 'SCHEDULED' : 'SENT'
      const result = await request(
        `/api/search?q=${encodeURIComponent(query.trim())}&status=${status}`
      )
      setSearchResults(result.data || [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Search failed')
      setSearchResults([])
    }
  }

  async function loadSenders() {
    const result = await request('/api/senders')
    const list = result.data?.senders || result.data || []

    setSenders(list)

    if (list.length && !senderId) {
      setSenderId(list[0].id)
      setHourlyLimit(list[0].hourlyLimit)
      setMinDelayMs(list[0].minDelayMs)
    }
  }

  async function loadSlack() {
    try {
      const result = await request('/api/slack/status')
      setSlackConnected(Boolean(result.connected ?? result.data?.connected))
    } catch {
      setSlackConnected(false)
    }
  }

  async function refresh() {
    setError('')

    try {
      await Promise.all([loadEmails(), loadSenders(), loadSlack()])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load dashboard data')
    }
  }

  useEffect(() => {
    request('/api/auth/me')
      .then(result => {
        const currentUser = result.data?.user || result.data
        setUser(currentUser)
      })
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (user) refresh()
  }, [user, tab])

  async function login() {
    window.location.href = `${API}/api/auth/google`
  }

  async function logout() {
    try {
      await request('/api/auth/logout', { method: 'POST' })
    } finally {
      setUser(null)
      setEmails([])
    }
  }

  function openCompose() {
    setSelected(null)
    setCompose(true)
    setError('')
    setNotice('')

    const sender = senders.find(item => item.id === senderId)

    if (sender) {
      setHourlyLimit(sender.hourlyLimit)
      setMinDelayMs(sender.minDelayMs)
    }
  }

  function closeCompose() {
    setCompose(false)
    setRecipients('')
    setAttachments([])
    setSubject('')
    setBody('')
    setScheduleAt('')
    setError('')
  }

  async function handleRecipientFile(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0]
    if (!file) return

    try {
      const content = await file.text()

      const foundEmails = content.match(
        /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g
      ) || []

      const uniqueEmails = [
        ...new Set(foundEmails.map(email => email.toLowerCase()))
      ]

      if (uniqueEmails.length === 0) {
        setError('No email addresses found in the uploaded file.')
        return
      }

      setRecipients(current => {
        const existing = current
          .split(/[\s,;]+/)
          .filter(Boolean)

        return [...new Set([...existing, ...uniqueEmails])].join('\n')
      })

      setNotice(`${uniqueEmails.length} email addresses imported successfully.`)
      setError('')
    } catch {
      setError('Could not read the uploaded file.')
    }

    event.target.value = ''
  }

  function handleAttachmentFiles(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const selectedFiles = Array.from(event.target.files || [])

    if (selectedFiles.length === 0) return

    const validFiles: File[] = []
    const rejectedFiles: string[] = []

    for (const file of selectedFiles) {
      const extension = file.name
        .substring(file.name.lastIndexOf('.'))
        .toLowerCase()

      if (!ALLOWED_ATTACHMENT_EXTENSIONS.includes(extension)) {
        rejectedFiles.push(`${file.name}: unsupported file type`)
        continue
      }

      if (file.size > MAX_FILE_SIZE) {
        rejectedFiles.push(`${file.name}: exceeds 10 MB`)
        continue
      }

      validFiles.push(file)
    }

    setAttachments(current => {
      const combined = [...current, ...validFiles]
      const unique: File[] = []

      for (const file of combined) {
        const duplicate = unique.some(
          existing =>
            existing.name === file.name &&
            existing.size === file.size &&
            existing.lastModified === file.lastModified
        )

        if (!duplicate) unique.push(file)
      }

      if (unique.length > MAX_ATTACHMENTS) {
        rejectedFiles.push('Maximum 10 attachments are allowed.')
      }

      return unique.slice(0, MAX_ATTACHMENTS)
    })

    if (rejectedFiles.length > 0) {
      setError(rejectedFiles.join('\n'))
    } else {
      setError('')
    }

    event.target.value = ''
  }

  function removeAttachment(index: number) {
    setAttachments(current =>
      current.filter((_, fileIndex) => fileIndex !== index)
    )
  }

  function formatFileSize(bytes: number) {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  }

  function setQuickSchedule(minutes: number) {
    const date = new Date(Date.now() + minutes * 60 * 1000)
    const local = new Date(
      date.getTime() - date.getTimezoneOffset() * 60000
    )
      .toISOString()
      .slice(0, 16)

    setScheduleAt(local)
  }

  async function scheduleEmail(
    event: React.FormEvent,
    sendNow = false
  ) {
    event.preventDefault()

    setBusy(true)
    setError('')
    setNotice('')

    try {
      const recipientList = [
        ...new Set(
          recipients
            .split(/[\s,;]+/)
            .map(email => email.trim().toLowerCase())
            .filter(Boolean)
        ),
      ]

      if (recipientList.length === 0) {
        throw new Error('Please enter at least one recipient email address.')
      }

      if (recipientList.length > 500) {
        throw new Error('A maximum of 500 recipients is allowed per batch.')
      }

      const invalidEmails = recipientList.filter(
        email => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      )

      if (invalidEmails.length > 0) {
        throw new Error(`Invalid email address: ${invalidEmails[0]}`)
      }

      if (!senderId) {
        throw new Error('Please select a sender account.')
      }

      if (!subject.trim() || !body.trim()) {
        throw new Error('Subject and message are required.')
      }

      const selectedSchedule = sendNow
        ? new Date()
        : new Date(scheduleAt)

      if (!sendNow && (!scheduleAt || selectedSchedule <= new Date())) {
        throw new Error('Please select a future date and time.')
      }

      if (
        !Number.isInteger(hourlyLimit) ||
        hourlyLimit < 1 ||
        hourlyLimit > 10000
      ) {
        throw new Error('Hourly limit must be between 1 and 10000.')
      }

      if (
        !Number.isInteger(minDelayMs) ||
        minDelayMs < 0 ||
        minDelayMs > 3600000
      ) {
        throw new Error('Minimum delay must be between 0 and 3600000 ms.')
      }

      const formData = new FormData()

      formData.append('senderAccountId', senderId)
      formData.append('recipients', JSON.stringify(recipientList))
      formData.append('subject', subject.trim())
      formData.append('body', body)
      formData.append('scheduledAt', selectedSchedule.toISOString())
      formData.append('hourlyLimit', String(hourlyLimit))
      formData.append('minDelayMs', String(minDelayMs))
      formData.append('sendNow', String(sendNow))

      attachments.forEach(file => {
        formData.append('attachments', file)
      })

      await request('/api/emails/schedule-bulk', {
        method: 'POST',
        body: formData,
      })

      setNotice(
        `${recipientList.length} emails ${sendNow ? 'queued for sending' : 'scheduled'} successfully.`
      )

      closeCompose()
      await loadEmails('scheduled')
      setTab('scheduled')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not schedule emails')
    } finally {
      setBusy(false)
    }
  }

  async function cancelEmail(id: string) {
    if (!window.confirm('Cancel this scheduled email?')) return

    try {
      await request(`/api/emails/${id}`, { method: 'DELETE' })
      setSelected(null)
      setNotice('Scheduled email cancelled.')
      await loadEmails('scheduled')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not cancel email')
    }
  }

  async function updateSender(sender: Sender) {
    if (
      !Number.isInteger(Number(sender.hourlyLimit)) ||
      sender.hourlyLimit < 1 ||
      sender.hourlyLimit > 10000
    ) {
      setError('Hourly limit must be between 1 and 10000.')
      return
    }

    if (
      !Number.isInteger(Number(sender.minDelayMs)) ||
      sender.minDelayMs < 0 ||
      sender.minDelayMs > 3600000
    ) {
      setError('Minimum delay must be between 0 and 3600000 ms.')
      return
    }

    try {
      await request(`/api/senders/${sender.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          hourlyLimit: Number(sender.hourlyLimit),
          minDelayMs: Number(sender.minDelayMs),
        }),
      })

      setNotice('Sender settings updated successfully.')
      setError('')
      await loadSenders()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update sender settings')
    }
  }

  async function addSender(event: React.FormEvent) {
    event.preventDefault()

    try {
      const result = await request('/api/senders', {
        method: 'POST',
        body: JSON.stringify({
          email: newSender,
          displayName: 'My sender',
        }),
      })

      setNewSender('')
      setNotice('Sender account added.')
      await loadSenders()

      if (result.data?.id) setSenderId(result.data.id)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add sender')
    }
  }

  const visibleEmails = search.trim() ? searchResults : emails

  if (loading) {
    return (
      <div className="loading-screen">
        <Loader2 className="spin" /> Loading ReachInbox...
      </div>
    )
  }

  if (!user) {
    return (
      <main className="login-page">
        <div className="login-card">
          <div className="brand-mark"><Mail size={25} /></div>
          <h1>ReachInbox</h1>
          <p className="muted">Your email scheduling workspace.</p>
          <button className="google-button" onClick={login}>
            <span className="google-g">G</span> Continue with Google
          </button>
          <p className="login-foot">
            Sign in to schedule and manage your emails.
          </p>
        </div>
      </main>
    )
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark small"><Mail size={19} /></span>
          ReachInbox
        </div>

        <div className="top-actions">
          <button className="icon-button" title="Refresh" onClick={refresh}>
            <RefreshCw size={17} />
          </button>

          <div className="profile">
            {user.picture || user.avatar ? (
              <img src={user.picture || user.avatar} alt="Profile" />
            ) : (
              <span className="avatar"><User size={17} /></span>
            )}

            <div className="profile-info">
              <strong>{user.name || 'Account'}</strong>
              <span>{user.email || ''}</span>
            </div>
          </div>

          <button className="icon-button" title="Logout" onClick={logout}>
            <LogOut size={17} />
          </button>
        </div>
      </header>

      <div className="workspace">
        <aside className="sidebar">
          <button className="compose-button" onClick={openCompose}>
            <Plus size={18} /> Compose New Email
          </button>

          <div className="nav-label">MAILBOX</div>

          <button
            className={`nav-item ${tab === 'scheduled' ? 'active' : ''}`}
            onClick={() => {
              setTab('scheduled')
              setSelected(null)
              setCompose(false)
              if (search.trim()) performSearch(search, 'scheduled')
            }}
          >
            <Clock size={18} /> Scheduled
            <span>{tab === 'scheduled' ? emails.length : ''}</span>
          </button>

          <button
            className={`nav-item ${tab === 'sent' ? 'active' : ''}`}
            onClick={() => {
              setTab('sent')
              setSelected(null)
              setCompose(false)
              if (search.trim()) performSearch(search, 'sent')
            }}
          >
            <Send size={18} /> Sent
          </button>

          <div className="sidebar-bottom">
            <button className="nav-item" onClick={() => setSettings(true)}>
              <Settings size={18} /> Settings
            </button>

            <div className="connection">
              <span className={slackConnected ? 'dot online' : 'dot'} />
              Slack {slackConnected ? 'connected' : 'not connected'}
            </div>
          </div>
        </aside>

        <section className="email-list">
          <div className="list-heading">
            <div>
              <h2>{tab === 'scheduled' ? 'Scheduled Emails' : 'Sent Emails'}</h2>
              <p>
                {tab === 'scheduled'
                  ? 'Emails waiting to be sent'
                  : 'Your sent email history'}
              </p>
            </div>

            <button className="icon-button" onClick={() => loadEmails()}>
              <RefreshCw size={16} />
            </button>
          </div>

          <div className="search-box">
            <Search size={16} />
            <input
              value={search}
              onChange={e => {
                setSearch(e.target.value)
                performSearch(e.target.value)
              }}
              placeholder="Search emails..."
            />
          </div>

          {notice && (
            <div className="notice">
              <CheckCircle2 size={15} />
              {notice}
              <button onClick={() => setNotice('')}><X size={14} /></button>
            </div>
          )}

          {error && (
            <div className="error-message">
              <AlertCircle size={15} />
              {error}
              <button onClick={() => setError('')}><X size={14} /></button>
            </div>
          )}

          <div className="email-items">
            {visibleEmails.length === 0 ? (
              <div className="empty-state">
                <Inbox size={30} />
                <strong>No {tab} emails</strong>
                <span>Your {tab} emails will appear here.</span>
              </div>
            ) : (
              visibleEmails.map(email => (
                <button
                  key={email.id}
                  className={`email-row ${selected?.id === email.id ? 'chosen' : ''}`}
                  onClick={() => {
                    setSelected(email)
                    setCompose(false)
                  }}
                >
                  <div className="email-row-top">
                    <strong>{email.toEmail}</strong>
                    <span>
                      {new Date(email.sentAt || email.scheduledAt).toLocaleDateString()}
                    </span>
                  </div>

                  <div className="email-subject">
                    {email.subject || '(No subject)'}
                  </div>

                  <div className="email-preview">{email.body}</div>

                  {email.attachments && email.attachments.length > 0 && (
                    <div className="email-attachments">
                      <Paperclip size={14} />
                      <span>
                        {email.attachments.map(file => file.originalName || file.filename).join(", ")}
                      </span>
                    </div>
                  )}

                  <div className="email-row-bottom">
                    <span className={`status ${email.status.toLowerCase()}`}>
                      {email.status}
                    </span>
                    <ChevronRight size={15} />
                  </div>
                </button>
              ))
            )}
          </div>
        </section>

        <main className="content-panel">
          {compose ? (
            <div className="compose-panel">
              <div className="panel-heading">
                <div>
                  <button
                    type="button"
                    className="back-button"
                    onClick={closeCompose}
                  >
                    <ArrowLeft size={16} /> Back
                  </button>
                  <h2>Compose New Email</h2>
                  <p>Create and schedule your email campaign.</p>
                </div>

                <button className="icon-button" onClick={closeCompose}>
                  <X size={19} />
                </button>
              </div>

              <form
                onSubmit={event => scheduleEmail(event, false)}
                className="compose-form"
              >
                <label>
                  From
                  <select
                    value={senderId}
                    onChange={e => {
                      const id = e.target.value
                      setSenderId(id)

                      const sender = senders.find(item => item.id === id)
                      if (sender) {
                        setHourlyLimit(sender.hourlyLimit)
                        setMinDelayMs(sender.minDelayMs)
                      }
                    }}
                    required
                  >
                    <option value="">Choose sender account</option>
                    {senders
                      .filter(sender => sender.isActive)
                      .map(sender => (
                        <option key={sender.id} value={sender.id}>
                          {sender.displayName || sender.email} ({sender.email})
                        </option>
                      ))}
                  </select>
                </label>

                <label>
                  To
                  <textarea
                    value={recipients}
                    onChange={e => setRecipients(e.target.value)}
                    placeholder="Enter recipient email addresses separated by commas or new lines"
                    rows={4}
                    required
                  />
                  <small>
                    {recipients.split(/[\s,;]+/).filter(Boolean).length} recipient(s)
                  </small>
                </label>

                <label>
                  <span className="upload-label">
                    <Paperclip size={15} /> Upload recipients (CSV / TXT)
                  </span>
                  <input
                    type="file"
                    accept=".csv,.txt,text/csv,text/plain"
                    onChange={handleRecipientFile}
                  />
                </label>

                <div className="attachment-section">
                  <div className="attachment-heading">
                    <strong>
                      <Paperclip size={16} /> Attachments
                    </strong>
                    <small>{attachments.length}/{MAX_ATTACHMENTS} files</small>
                  </div>

                  <label className="attachment-picker">
                    <Paperclip size={17} />
                    <span>Select files to attach</span>
                    <small>PDF, Word, Excel, CSV, TXT and images Ãƒâ€šÃ‚Â· 10 MB per file</small>
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.png,.jpg,.jpeg"
                      onChange={handleAttachmentFiles}
                      disabled={attachments.length >= MAX_ATTACHMENTS}
                    />
                  </label>

                  {attachments.length > 0 && (
                    <div className="attachment-list">
                      {attachments.map((file, index) => (
                        <div
                          className="attachment-item"
                          key={`${file.name}-${file.lastModified}-${index}`}
                        >
                          <FileText size={18} />
                          <div className="attachment-file-info">
                            <strong>{file.name}</strong>
                            <small>{formatFileSize(file.size)}</small>
                          </div>
                          <button
                            type="button"
                            className="attachment-remove"
                            title={`Remove ${file.name}`}
                            onClick={() => removeAttachment(index)}
                          >
                            <X size={16} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="sender-settings-grid">
                  <label>
                    Hourly email limit
                    <input
                      type="number"
                      min="1"
                      max="10000"
                      value={hourlyLimit}
                      onChange={e => setHourlyLimit(Number(e.target.value))}
                      required
                    />
                  </label>

                  <label>
                    Minimum delay (milliseconds)
                    <input
                      type="number"
                      min="0"
                      max="3600000"
                      value={minDelayMs}
                      onChange={e => setMinDelayMs(Number(e.target.value))}
                      required
                    />
                  </label>
                </div>

                <label>
                  Subject
                  <input
                    value={subject}
                    onChange={e => setSubject(e.target.value)}
                    placeholder="Enter email subject"
                    required
                  />
                </label>

                <label className="message-editor-label">
  Message

  <RichTextEditor
    value={body}
    onChange={setBody}
    placeholder="Write your email message here..."
  />

  <small className="editor-help-text">
    Select text and use the toolbar to format your email.
  </small>
</label>
                <label>
                  Schedule date and time
                  <input
                    type="datetime-local"
                    value={scheduleAt}
                    onChange={e => setScheduleAt(e.target.value)}
                    min={new Date(Date.now() + 60000).toISOString().slice(0, 16)}
                    required
                  />
                </label>

                <div className="quick-schedule">
                  <span>Quick schedule</span>
                  <button type="button" onClick={() => setQuickSchedule(60)}>
                    In 1 hour
                  </button>
                  <button type="button" onClick={() => setQuickSchedule(1440)}>
                    Tomorrow
                  </button>
                  <button type="button" onClick={() => setQuickSchedule(2880)}>
                    In 2 days
                  </button>
                </div>

                <div className="form-actions">
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={closeCompose}
                  >
                    Discard
                  </button>

                  <button
                    type="button"
                    className="primary-button"
                    onClick={event => {
                      const form = event.currentTarget.form
                      if (form) scheduleEmail(
                        {
                          preventDefault: () => {},
                        } as React.FormEvent,
                        true
                      )
                    }}
                  >
                    {busy ? <Loader2 className="spin" size={16} /> : <Send size={16} />}
                    Send Now
                  </button>

                  <button
                    type="submit"
                    className="primary-button"
                    disabled={busy || !senders.some(s => s.id === senderId && s.isActive)}
                  >
                    {busy ? (
                      <Loader2 className="spin" size={16} />
                    ) : (
                      <CalendarDays size={16} />
                    )}
                    Send Later
                  </button>
                </div>
              </form>
            </div>
          ) : selected ? (
            <div className="detail-panel">
              <div className="panel-heading">
                <div>
                  <span className={`status ${selected.status.toLowerCase()}`}>
                    {selected.status}
                  </span>
                  <h2>{selected.subject || '(No subject)'}</h2>
                </div>

                <button className="icon-button" onClick={() => setSelected(null)}>
                  <X size={19} />
                </button>
              </div>

              <div className="detail-meta">
                <div>
                  <span>To</span>
                  <strong>{selected.toEmail}</strong>
                </div>
                <div>
                  <span>From</span>
                  <strong>{selected.senderAccount?.email || 'Sender account'}</strong>
                </div>
                <div>
                  <span>{tab === 'sent' ? 'Sent' : 'Scheduled for'}</span>
                  <strong>
                    {new Date(selected.sentAt || selected.scheduledAt).toLocaleString()}
                  </strong>
                </div>
              </div>

              <div
                className="message-body"
                dangerouslySetInnerHTML={{
                  __html: DOMPurify.sanitize(selected.body || '', {
                    ALLOWED_TAGS: [
                      'b', 'strong', 'i', 'em', 'u',
                      'p', 'br', 'div', 'span',
                      'ul', 'ol', 'li', 'a'
                    ],
                    ALLOWED_ATTR: ['href', 'target', 'rel']
                  })
                }}
              />

              {selected.attachments && selected.attachments.length > 0 && (
                <section className="detail-attachments">
                  <h3>
                    <Paperclip size={16} />
                    Attachments ({selected.attachments.length})
                  </h3>

                  {selected.attachments.map((file, index) => (
                    <div
                      className="detail-attachment"
                      key={`${file.filename}-${index}`}
                    >
                      <FileText size={20} />

                      <div className="detail-attachment-info">
                        <strong>{file.originalName || file.filename}</strong>
                        <span>
                          {file.mimetype} Â· {formatAttachmentSize(file.size)}
                        </span>
                      </div>

                      <button
                        type="button"
                        className="attachment-download"
                        onClick={() =>
                          downloadAttachment(
                            selected.id,
                            index,
                            file.originalName || file.filename
                          )
                        }
                      >
                        Download
                      </button>
                    </div>
                  ))}
                </section>
              )}

              {tab === 'scheduled' && selected.status === 'SCHEDULED' && (
                <button
                  className="danger-button"
                  onClick={() => cancelEmail(selected.id)}
                >
                  <Trash2 size={16} /> Cancel scheduled email
                </button>
              )}
            </div>
          ) : (
            <div className="welcome-panel">
              <div className="welcome-icon"><Mail size={28} /></div>
              <h2>Welcome to ReachInbox</h2>
              <p>
                Select an email to view its details, or compose a new email
                campaign.
              </p>
              <button className="primary-button" onClick={openCompose}>
                <Plus size={17} /> Compose New Email
              </button>
            </div>
          )}
        </main>
      </div>

      {settings && (
        <div className="modal-backdrop" onClick={() => setSettings(false)}>
          <div
            className="settings-modal"
            onClick={e => e.stopPropagation()}
          >
            <div className="panel-heading">
              <div>
                <h2>Settings</h2>
                <p>Manage sender accounts and integrations.</p>
              </div>
              <button className="icon-button" onClick={() => setSettings(false)}>
                <X size={19} />
              </button>
            </div>

            <h3>Sender accounts</h3>

            {senders.length === 0 ? (
              <p className="muted">No sender accounts added.</p>
            ) : (
              senders.map(sender => (
                <div className="sender-settings-card" key={sender.id}>
                  <div className="sender-item">
                    <div>
                      <strong>{sender.displayName || sender.email}</strong>
                      <span>{sender.email}</span>
                    </div>
                    <span className={sender.isActive ? 'active-text' : 'muted'}>
                      {sender.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  <div className="sender-settings-grid">
                    <label>
                      Hourly email limit
                      <input
                        type="number"
                        min="1"
                        max="10000"
                        value={sender.hourlyLimit}
                        onChange={e =>
                          setSenders(current =>
                            current.map(item =>
                              item.id === sender.id
                                ? { ...item, hourlyLimit: Number(e.target.value) }
                                : item
                            )
                          )
                        }
                      />
                    </label>

                    <label>
                      Minimum delay (milliseconds)
                      <input
                        type="number"
                        min="0"
                        max="3600000"
                        value={sender.minDelayMs}
                        onChange={e =>
                          setSenders(current =>
                            current.map(item =>
                              item.id === sender.id
                                ? { ...item, minDelayMs: Number(e.target.value) }
                                : item
                            )
                          )
                        }
                      />
                    </label>
                  </div>

                  <button
                    type="button"
                    className="primary-button"
                    onClick={() => updateSender(sender)}
                  >
                    Save settings
                  </button>
                </div>
              ))
            )}

            <form className="sender-form" onSubmit={addSender}>
              <input
                type="email"
                placeholder="Add sender email address"
                value={newSender}
                onChange={e => setNewSender(e.target.value)}
                required
              />
              <button className="primary-button">Add sender</button>
            </form>

            <h3>Slack notifications</h3>

            <div className="slack-row">
              <span><Link2 size={17} /> Slack integration</span>
              <span className={slackConnected ? 'active-text' : 'muted'}>
                {slackConnected ? 'Connected' : 'Not connected'}
              </span>
            </div>

            {!slackConnected && (
              <a className="slack-link" href={`${API}/api/slack/connect`}>
                Connect Slack workspace
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default App











