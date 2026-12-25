import { useEffect, useState } from 'react'
import {
  Archive, ArrowRight, Award, CalendarDays, ChevronRight, Globe2,
  Home, Menu, Music2, Shield, Sparkles, Trophy, Vote, X
} from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import AdminPanel from './AdminPanel'
import type { Session } from '@supabase/supabase-js'

type Page = 'home' | 'issues' | 'voting' | 'results' | 'archive' | 'admin'

type Issue = {
  id: string
  issue_number: number
  title: string
  status: 'draft' | 'voting' | 'completed' | 'published'
  event_date: string | null
}

const navigation: { id: Page; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Головна', icon: Home },
  { id: 'issues', label: 'Випуски', icon: CalendarDays },
  { id: 'voting', label: 'Голосування', icon: Vote },
  { id: 'results', label: 'Результати', icon: Trophy },
  { id: 'archive', label: 'Архів', icon: Archive },
]

const statusLabels: Record<Issue['status'], string> = {
  draft: 'Підготовка',
  voting: 'Голосування',
  completed: 'Завершено',
  published: 'Опубліковано',
}

function App() {
  const [page, setPage] = useState<Page>('home')
  const [mobileMenu, setMobileMenu] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)

  useEffect(() => {
    if (!supabase) return
    let active = true
    supabase.auth.getSession().then(({ data }) => { if (active) setSession(data.session) })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession))
    return () => { active = false; listener.subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    let active = true
    async function checkAdmin() {
      if (!supabase || !session) { setIsAdmin(false); return }
      const { data } = await supabase.from('profiles').select('role').eq('id', session.user.id).maybeSingle()
      if (active) setIsAdmin(data?.role === 'admin')
    }
    void checkAdmin()
    return () => { active = false }
  }, [session])

  const visibleNavigation = [...navigation, { id: 'admin' as Page, label: isAdmin ? 'Адмінпанель' : 'Вхід адміністратора', icon: Shield }]

  const selectPage = (next: Page) => {
    setPage(next)
    setMobileMenu(false)
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileMenu ? 'sidebar-open' : ''}`}>
        <div className="brand">
          <div className="brand-mark"><span>G</span><i /></div>
          <div><strong>GYVATĖ<span>VISION</span></strong><small>МУЗИЧНИЙ КОНКУРС</small></div>
          <button className="icon-button mobile-close" onClick={() => setMobileMenu(false)} aria-label="Закрити меню"><X /></button>
        </div>

        <div className="nav-caption">МЕНЮ</div>
        <nav className="main-nav">
          {visibleNavigation.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`nav-link ${page === id ? 'active' : ''}`} onClick={() => selectPage(id)}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
              {page === id && <span className="active-dot" />}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="season-card">
            <div className="season-icon"><Sparkles size={17} /></div>
            <div><strong>GyvatėVision</strong><span>Твоя музична сцена</span></div>
          </div>
          <div className="sidebar-foot"><span className="status-dot" /> Система готова до налаштування</div>
        </div>
      </aside>

      {mobileMenu && <button className="mobile-backdrop" onClick={() => setMobileMenu(false)} aria-label="Закрити меню" />}

      <main className="main-area">
        <header className="topbar">
          <button className="icon-button mobile-menu-button" onClick={() => setMobileMenu(true)} aria-label="Відкрити меню"><Menu /></button>
          <div className="breadcrumb">GYVATĖVISION <ChevronRight size={14} /> <span>{visibleNavigation.find(item => item.id === page)?.label ?? (page === 'admin' ? 'Адмінпанель' : '')}</span></div>
          <div className="topbar-right"><span className="edition-label"><Globe2 size={15} /> МІЖНАРОДНИЙ КОНКУРС</span><div className="avatar">GV</div></div>
        </header>

        <div className="page-content">
          {!isSupabaseConfigured && (
            <div className="setup-notice"><span className="notice-indicator" /><div><strong>Підключення бази даних</strong><p>Інтерфейс створено. Наступний етап — безпечне підключення Supabase.</p></div></div>
          )}

          {page === 'home' && <HomePage onNavigate={selectPage} />}
          {page === 'issues' && <PlaceholderPage icon={<CalendarDays />} title="Випуски" description="Тут з'явиться список усіх випусків GyvatėVision, їхні статуси та учасники." />}
          {page === 'voting' && <PlaceholderPage icon={<Vote />} title="Голосування" description="Тут буде форма голосування з перевіркою правил на сервері Supabase." />}
          {page === 'results' && <PlaceholderPage icon={<Trophy />} title="Результати" description="Тут відображатимуться офіційні результати опублікованих випусків." />}
          {page === 'archive' && <PlaceholderPage icon={<Archive />} title="Архів" description="Історія випусків, учасників, пісень і переможців конкурсу." />}
          {page === 'admin' && supabase && <AdminPanel supabase={supabase} session={session} onSignOut={() => { void supabase?.auth.signOut() }} />}
          <footer className="page-footer"><span>GYVATĖVISION</span><span>МУЗИКА ОБ'ЄДНУЄ СВІТ</span><span>© 2026</span></footer>
        </div>
      </main>
    </div>
  )
}

function HomePage({ onNavigate }: { onNavigate: (page: Page) => void }) {
  const [issue, setIssue] = useState<Issue | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    let isActive = true

    async function loadCurrentIssue() {
      if (!supabase) {
        if (isActive) {
          setLoadError('Supabase ще не налаштовано для цього середовища.')
          setLoading(false)
        }
        return
      }

      const client = supabase
      const { data, error } = await client
        .from('issues')
        .select('id, issue_number, title, status, event_date')
        .neq('issue_number', 999)
        .order('issue_number', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (!isActive) return

      if (error) {
        setLoadError(`Помилка Supabase (${error.code || 'без коду'}): ${error.message}`)
      } else {
        setIssue(data as Issue | null)
      }
      setLoading(false)
    }

    loadCurrentIssue()
    return () => { isActive = false }
  }, [])

  return (
    <>
      <section className="welcome-row">
        <div><div className="eyebrow"><span /> ВАША МУЗИЧНА СЦЕНА</div><h1>Музика не має<br /><em>кордонів.</em></h1><p className="welcome-copy">Світ талантів, країн і музики — на одній сцені.</p></div>
        <div className="hero-art" aria-hidden="true"><div className="hero-ring ring-one" /><div className="hero-ring ring-two" /><div className="hero-orb"><Music2 size={54} strokeWidth={1.1} /></div><span className="hero-star star-a">✳</span><span className="hero-star star-b">✦</span><span className="hero-orbit-label">EST. GYVATĖVISION</span></div>
      </section>

      <section className="current-issue-panel">
        <div className="current-issue-heading">
          <div><div className="eyebrow">ЗАРАЗ У GYVATĖVISION</div><h2>Поточний випуск</h2></div>
          {issue && <span className={`issue-status status-${issue.status}`}>{statusLabels[issue.status]}</span>}
        </div>
        {loading ? (
          <p className="issue-message">Завантажуємо дані з Supabase…</p>
        ) : loadError ? (
          <p className="issue-message issue-error">{loadError}</p>
        ) : issue ? (
          <div className="current-issue-details">
            <div className="issue-number">#{issue.issue_number}</div>
            <div className="issue-copy"><strong>{issue.title}</strong><span>{issue.event_date ? new Date(issue.event_date).toLocaleDateString('uk-UA') : 'Дата поки не вказана'}</span></div>
            <button className="issue-open-button" onClick={() => onNavigate('issues')}>Переглянути випуски <ArrowRight size={16} /></button>
          </div>
        ) : (
          <p className="issue-message">Поки що немає випусків для відображення.</p>
        )}
      </section>

      <section className="section-heading"><div><div className="eyebrow">ПОЧНИ ЗВІДСИ</div><h2>Твій GyvatėVision</h2></div><span className="section-index">01 / 04</span></section>
      <div className="feature-grid">
        <button className="feature-card feature-primary" onClick={() => onNavigate('issues')}><div className="feature-top"><span className="feature-icon"><CalendarDays /></span><ArrowRight className="feature-arrow" /></div><div><span className="card-kicker">УСІ ВИПУСКИ</span><h3>Музична історія<br />триває.</h3><p>Переглядай випуски та знайомся з учасниками.</p></div><span className="card-number">01</span></button>
        <button className="feature-card" onClick={() => onNavigate('voting')}><div className="feature-top"><span className="feature-icon"><Vote /></span><ArrowRight className="feature-arrow" /></div><div><span className="card-kicker">ТВОЄ РІШЕННЯ</span><h3>Час<br />голосувати.</h3><p>Підтримай улюблені музичні роботи.</p></div><span className="card-number">02</span></button>
        <button className="feature-card" onClick={() => onNavigate('results')}><div className="feature-top"><span className="feature-icon"><Award /></span><ArrowRight className="feature-arrow" /></div><div><span className="card-kicker">ТАБЛИЦІ БАЛІВ</span><h3>Хто стане<br />переможцем?</h3><p>Результати та історія перемог.</p></div><span className="card-number">03</span></button>
      </div>

      <section className="bottom-banner"><div className="banner-symbol"><Shield size={22} /></div><div><strong>Єдиний простір для всіх випусків</strong><p>Учасники, голосування та результати — в одній системі.</p></div><button onClick={() => onNavigate('archive')}>Перейти до архіву <ArrowRight size={16} /></button></section>
    </>
  )
}

function PlaceholderPage({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return <section className="placeholder"><div className="placeholder-icon">{icon}</div><div className="eyebrow">GYVATĖVISION / РОЗДІЛ</div><h1>{title}</h1><p>{description}</p><div className="placeholder-line"><span /> РОЗДІЛ ГОТУЄТЬСЯ ДО ЗАПУСКУ</div></section>
}

export default App
