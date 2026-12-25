import { useEffect, useState } from 'react'\nimport type { FormEvent } from 'react'
import type { SupabaseClient, Session } from '@supabase/supabase-js'

type Issue = {
  id: string
  issue_number: number
  title: string
  issue_type: string
  scoring_system: string
  status: 'draft' | 'voting' | 'completed' | 'published'
  event_date: string | null
  description: string | null
}
type Country = { id: string; name: string; country_code: string; flag: string | null }
type Entry = { id: string; country_id: string | null; entry_type: string; symbol: string | null; performer: string; song: string; song_url: string | null }

const statusNames: Record<Issue['status'], string> = {
  draft: 'Підготовка', voting: 'Голосування', completed: 'Завершено', published: 'Опубліковано',
}

export default function AdminPanel({ supabase, session, onSignOut }: {
  supabase: SupabaseClient
  session: Session | null
  onSignOut: () => void
}) {
  const [role, setRole] = useState<string | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authError, setAuthError] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [issues, setIssues] = useState<Issue[]>([])
  const [countries, setCountries] = useState<Country[]>([])
  const [selectedIssue, setSelectedIssue] = useState('')
  const [entries, setEntries] = useState<Entry[]>([])
  const [issueForm, setIssueForm] = useState({ issue_number: '', title: '', issue_type: 'Звичайний', scoring_system: 'gyvatevision', event_date: '', description: '' })
  const [entryForm, setEntryForm] = useState({ country_id: '', performer: '', song: '', song_url: '' })

  useEffect(() => {
    let active = true
    async function checkRole() {
      if (!session) { setRole(null); setAuthLoading(false); return }
      setAuthLoading(true)
      const { data, error } = await supabase.from('profiles').select('role').eq('id', session.user.id).maybeSingle()
      if (!active) return
      setRole(error ? 'error' : data?.role ?? 'participant')
      setAuthLoading(false)
    }
    checkRole()
    return () => { active = false }
  }, [session, supabase])

  useEffect(() => {
    if (role !== 'admin') return
    void loadAdminData()
  }, [role])

  useEffect(() => {
    if (selectedIssue) void loadEntries(selectedIssue)
    else setEntries([])
  }, [selectedIssue])

  async function loadAdminData() {
    setBusy(true)
    const [issueResult, countryResult] = await Promise.all([
      supabase.from('issues').select('id, issue_number, title, issue_type, scoring_system, status, event_date, description').order('issue_number', { ascending: false }),
      supabase.from('countries').select('id, name, country_code, flag').order('name'),
    ])
    if (issueResult.error) setNotice('Не вдалося завантажити випуски: ' + issueResult.error.message)
    else {
      const rows = (issueResult.data ?? []) as Issue[]
      setIssues(rows.filter(item => item.issue_number !== 999))
      if (!selectedIssue && rows.length) setSelectedIssue(rows.find(item => item.issue_number !== 999)?.id ?? '')
    }
    if (countryResult.error) setNotice('Не вдалося завантажити країни: ' + countryResult.error.message)
    else setCountries((countryResult.data ?? []) as Country[])
    setBusy(false)
  }

  async function loadEntries(issueId: string) {
    const { data, error } = await supabase.from('entries')
      .select('id, country_id, entry_type, symbol, performer, song, song_url')
      .eq('issue_id', issueId).order('created_at')
    if (error) setNotice('Не вдалося завантажити пісні: ' + error.message)
    else setEntries((data ?? []) as Entry[])
  }

  async function signIn(event: FormEvent) {
    event.preventDefault()
    setBusy(true); setAuthError('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) setAuthError(error.message)
    setBusy(false)
  }

  async function createIssue(event: FormEvent) {
    event.preventDefault()
    if (!issueForm.issue_number || !issueForm.title.trim()) return
    setBusy(true); setNotice('')
    const { error } = await supabase.from('issues').insert({
      issue_number: Number(issueForm.issue_number), title: issueForm.title.trim(),
      issue_type: issueForm.issue_type, scoring_system: issueForm.scoring_system,
      status: 'draft', event_date: issueForm.event_date || null,
      description: issueForm.description.trim() || null,
    })
    if (error) setNotice('Не вдалося створити випуск: ' + error.message)
    else {
      setNotice('Випуск створено.')
      setIssueForm({ issue_number: '', title: '', issue_type: 'Звичайний', scoring_system: 'gyvatevision', event_date: '', description: '' })
      await loadAdminData()
    }
    setBusy(false)
  }

  async function updateStatus(issueId: string, status: Issue['status']) {
    setBusy(true); setNotice('')
    const { error } = await supabase.from('issues').update({ status, updated_at: new Date().toISOString() }).eq('id', issueId)
    if (error) setNotice('Не вдалося змінити статус: ' + error.message)
    else { setNotice('Статус випуску оновлено.'); await loadAdminData() }
    setBusy(false)
  }

  async function addEntry(event: FormEvent) {
    event.preventDefault()
    if (!selectedIssue || !entryForm.performer.trim() || !entryForm.song.trim()) return
    setBusy(true); setNotice('')
    const { error } = await supabase.from('entries').insert({
      issue_id: selectedIssue, country_id: entryForm.country_id || null,
      entry_type: 'country', performer: entryForm.performer.trim(),
      song: entryForm.song.trim(), song_url: entryForm.song_url.trim() || null,
    })
    if (error) setNotice('Не вдалося додати пісню: ' + error.message)
    else {
      setNotice('Пісню додано до випуску.')
      setEntryForm({ country_id: '', performer: '', song: '', song_url: '' })
      await loadEntries(selectedIssue)
    }
    setBusy(false)
  }

  if (!session) return (
    <section className="admin-wrap">
      <div className="admin-heading"><div className="eyebrow">ЗАХИЩЕНИЙ ДОСТУП</div><h1>Вхід адміністратора</h1><p>Увійди під своїм обліковим записом GyvatėVision.</p></div>
      <form className="admin-card admin-login" onSubmit={signIn}>
        <label>Email<input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required /></label>
        <label>Пароль<input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required /></label>
        {authError && <p className="admin-error">{authError}</p>}
        <button className="admin-primary" disabled={busy}>{busy ? 'Входимо…' : 'Увійти'}</button>
      </form>
    </section>
  )

  if (authLoading) return <p className="admin-message">Перевіряємо права доступу…</p>
  if (role !== 'admin') return (
    <section className="admin-wrap"><div className="admin-card"><div className="eyebrow">ДОСТУП ОБМЕЖЕНО</div><h2>{role === 'error' ? 'Не вдалося перевірити роль' : 'Цей розділ доступний лише адміністратору'}</h2><p>Увійди в обліковий запис, якому в таблиці profiles призначено роль admin.</p><button className="admin-secondary" onClick={onSignOut}>Вийти з акаунта</button></div></section>
  )

  return (
    <section className="admin-wrap">
      <div className="admin-title-row"><div className="admin-heading"><div className="eyebrow">КЕРУВАННЯ ПЛАТФОРМОЮ</div><h1>Адмінпанель</h1><p>Створюй випуски та наповнюй їх музичними роботами.</p></div><button className="admin-secondary" onClick={onSignOut}>Вийти</button></div>
      {notice && <div className={notice.startsWith('Не вдалося') ? 'admin-alert admin-alert-error' : 'admin-alert'}>{notice}</div>}
      <div className="admin-stats"><div className="admin-card"><span>Випуски</span><strong>{issues.length}</strong></div><div className="admin-card"><span>Країни в базі</span><strong>{countries.length}</strong></div><div className="admin-card"><span>Пісні вибраного випуску</span><strong>{entries.length}</strong></div></div>
      <div className="admin-columns">
        <form className="admin-card admin-form" onSubmit={createIssue}>
          <div className="admin-card-heading"><div><div className="eyebrow">НОВИЙ ЗАПИС</div><h2>Створити випуск</h2></div></div>
          <label>Номер випуску<input type="number" min="1" value={issueForm.issue_number} onChange={e => setIssueForm({ ...issueForm, issue_number: e.target.value })} required /></label>
          <label>Назва<input value={issueForm.title} onChange={e => setIssueForm({ ...issueForm, title: e.target.value })} required /></label>
          <div className="admin-form-grid"><label>Тип випуску<select value={issueForm.issue_type} onChange={e => setIssueForm({ ...issueForm, issue_type: e.target.value })}><option>Звичайний</option><option>Хіти</option><option>Тематичний</option><option>Спеціальний</option></select></label><label>Система балів<select value={issueForm.scoring_system} onChange={e => setIssueForm({ ...issueForm, scoring_system: e.target.value })}><option value="gyvatevision">GyvatėVision</option><option value="eurovision">Євробачення</option></select></label></div>
          <label>Дата проведення<input type="date" value={issueForm.event_date} onChange={e => setIssueForm({ ...issueForm, event_date: e.target.value })} /></label>
          <label>Опис<textarea rows={3} value={issueForm.description} onChange={e => setIssueForm({ ...issueForm, description: e.target.value })} /></label>
          <button className="admin-primary" disabled={busy}>{busy ? 'Збереження…' : 'Створити випуск'}</button>
        </form>
        <div className="admin-card admin-form">
          <div className="admin-card-heading"><div><div className="eyebrow">КЕРУВАННЯ</div><h2>Наявні випуски</h2></div><button className="admin-refresh" onClick={loadAdminData}>Оновити</button></div>
          {issues.length === 0 ? <p className="admin-message">{busy ? 'Завантаження…' : 'Випусків поки немає.'}</p> : <div className="admin-issue-list">{issues.map(item => <div className="admin-issue" key={item.id}><div><strong>#{item.issue_number} · {item.title}</strong><span>{statusNames[item.status] ?? item.status}</span></div><select aria-label={'Статус випуску ' + item.issue_number} value={item.status} onChange={e => updateStatus(item.id, e.target.value as Issue['status'])}><option value="draft">Підготовка</option><option value="voting">Голосування</option><option value="completed">Завершено</option><option value="published">Опубліковано</option></select></div>)}</div>}
        </div>
      </div>
      <div className="admin-card admin-form admin-entry-section">
        <div className="admin-card-heading"><div><div className="eyebrow">НАПОВНЕННЯ ВИПУСКУ</div><h2>Музичні роботи</h2></div></div>
        <label>Вибери випуск<select value={selectedIssue} onChange={e => setSelectedIssue(e.target.value)}><option value="">Вибрати випуск…</option>{issues.map(item => <option key={item.id} value={item.id}>#{item.issue_number} — {item.title}</option>)}</select></label>
        <form className="admin-entry-form" onSubmit={addEntry}>
          <label>Країна<select value={entryForm.country_id} onChange={e => setEntryForm({ ...entryForm, country_id: e.target.value })}><option value="">Без країни / символ</option>{countries.map(country => <option key={country.id} value={country.id}>{country.flag ? country.flag + ' ' : ''}{country.name} ({country.country_code})</option>)}</select></label>
          <label>Виконавець<input value={entryForm.performer} onChange={e => setEntryForm({ ...entryForm, performer: e.target.value })} required /></label>
          <label>Пісня<input value={entryForm.song} onChange={e => setEntryForm({ ...entryForm, song: e.target.value })} required /></label>
          <label>Посилання на пісню<input type="url" placeholder="https://" value={entryForm.song_url} onChange={e => setEntryForm({ ...entryForm, song_url: e.target.value })} /></label>
          <button className="admin-primary" disabled={busy || !selectedIssue}>Додати пісню</button>
        </form>
        <div className="admin-entry-list">{entries.map((entry, index) => <div className="admin-entry" key={entry.id}><span>{String(index + 1).padStart(2, '0')}</span><strong>{entry.performer} — {entry.song}</strong><small>{countries.find(c => c.id === entry.country_id)?.name ?? entry.entry_type}</small></div>)}</div>
      </div>
      <p className="admin-footnote">Зміни записуються безпосередньо в Supabase. Доступ до операцій визначається політиками безпеки бази даних.</p>
    </section>
  )
}
