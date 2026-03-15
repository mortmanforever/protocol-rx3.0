import React, { useState, useEffect } from 'react';

// ─── Constants ─────────────────────────────────────────────────
const STORAGE_KEY = 'protocols_v2';
const ACCENT_COLORS = [
  '#6EE7B7', '#A78BFA', '#FBBF24', '#F472B6', '#60A5FA',
  '#34D399', '#C084FC', '#FB923C', '#F87171', '#22D3EE',
  '#A3E635', '#E879F9', '#FCD34D', '#4ADE80', '#818CF8',
];
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYS_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SCHEDULE_TYPES = [
  { value: 'daily', label: 'Daily' },
  { value: 'eod', label: 'Every Other Day' },
  { value: '1x', label: '1x Per Week' },
  { value: '2x', label: '2x Per Week' },
  { value: '3x', label: '3x Per Week' },
  { value: 'custom', label: 'Custom Cycle' },
];
const WEEK_LABELS = ['1st', '2nd', '3rd', '4th'];
const TIME_SLOTS = [
  { value: 'morning', label: 'Morning', icon: '☀', sortOrder: 0 },
  { value: 'midday', label: 'Midday', icon: '◑', sortOrder: 1 },
  { value: 'evening', label: 'Evening', icon: '☾', sortOrder: 2 },
];
const TIME_SLOT_MAP = Object.fromEntries(TIME_SLOTS.map(t => [t.value, t]));

/*
  COLOR SYSTEM — all on #000 background
  ─────────────────────────────────────
  #FFFFFF  — primary text (names, headings, dose names)
  #CBD5E1  — secondary text (dose info, values, schedule summaries)
  #8896A6  — tertiary text (labels, section headers, row labels)
  #4A5568  — muted (inactive chips, empty states, nav arrows)
  #111827  — card/panel backgrounds
  #2D3748  — borders, dividers
  #6EE7B7  — accent green
*/

// ─── Helpers ───────────────────────────────────────────────────
const today = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};

const dateKey = (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;

const addDays = (d, n) => {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
};

const daysBetween = (a, b) => {
  const msA = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime();
  const msB = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime();
  return Math.round((msB - msA) / 86400000);
};

const weekOfMonth = (d) => Math.floor((d.getDate() - 1) / 7);

const isDoseDay = (protocol, date) => {
  if (protocol.paused) return false;
  const { scheduleType } = protocol;
  if (scheduleType === 'daily') return true;
  if (scheduleType === 'eod') {
    const start = new Date(protocol.startDate);
    const diff = daysBetween(start, date);
    return diff >= 0 && diff % 2 === 0;
  }
  if (scheduleType === '1x') {
    return date.getDay() === protocol.dayOfWeek && (protocol.weeksOfMonth || []).includes(weekOfMonth(date));
  }
  if (scheduleType === '2x' || scheduleType === '3x') {
    return (protocol.daysOfWeek || []).includes(date.getDay());
  }
  if (scheduleType === 'custom') {
    const start = new Date(protocol.startDate);
    const diff = daysBetween(start, date);
    if (diff < 0) return false;
    const cycle = (protocol.daysOn || 1) + (protocol.daysOff || 0);
    return (diff % cycle) < (protocol.daysOn || 1);
  }
  return false;
};

const getScheduleSummary = (p) => {
  if (p.scheduleType === 'daily') return 'Every day';
  if (p.scheduleType === 'eod') return 'Every other day';
  if (p.scheduleType === '1x') {
    const day = DAYS_FULL[p.dayOfWeek] || '—';
    const weeks = (p.weeksOfMonth || []).map(w => WEEK_LABELS[w]).join(', ');
    return `${day} · ${weeks || 'no weeks'}`;
  }
  if (p.scheduleType === '2x' || p.scheduleType === '3x') {
    return (p.daysOfWeek || []).map(d => DAYS_SHORT[d]).join(', ');
  }
  if (p.scheduleType === 'custom') {
    return `${p.daysOn || 0} on / ${p.daysOff || 0} off`;
  }
  return '';
};

const getNextDoseDate = (protocol) => {
  const t = today();
  for (let i = 0; i <= 365; i++) {
    const d = addDays(t, i);
    if (isDoseDay(protocol, d)) return d;
  }
  return null;
};

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const assignColor = (protocols) => {
  const used = new Set(protocols.map(p => p.color));
  return ACCENT_COLORS.find(c => !used.has(c)) || ACCENT_COLORS[protocols.length % ACCENT_COLORS.length];
};

// ─── Storage ───────────────────────────────────────────────────
const loadProtocols = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const v1 = localStorage.getItem('protocols_v1');
      if (v1) {
        const parsed = JSON.parse(v1);
        const migrated = parsed.map(p => {
          if (p.timeOfDay) return p;
          const h = p.timeHour ?? 8;
          let slot = 'morning';
          if (h >= 17) slot = 'evening';
          else if (h >= 11) slot = 'midday';
          const { timeHour, timeMinute, ...rest } = p;
          return { ...rest, timeOfDay: slot };
        });
        localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
        return migrated;
      }
      return [];
    }
    return JSON.parse(raw);
  } catch { return []; }
};

const saveProtocols = (protocols) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(protocols));
};

const hexToRgb = (hex) => {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return { r, g, b };
};

const colorWithAlpha = (hex, a) => {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
};

// ─── Components ────────────────────────────────────────────────

function DayDoses({ protocols, date }) {
  const dues = protocols
    .filter(p => !p.paused && isDoseDay(p, date))
    .sort((a, b) => (TIME_SLOT_MAP[a.timeOfDay]?.sortOrder ?? 0) - (TIME_SLOT_MAP[b.timeOfDay]?.sortOrder ?? 0));

  if (dues.length === 0) {
    return (
      <div style={{
        border: '1px dashed #2D3748',
        borderRadius: 14,
        padding: '28px 16px',
        textAlign: 'center',
      }}>
        <div style={{ fontSize: 18, marginBottom: 6, color: '#4A5568' }}>○</div>
        <div style={{ fontWeight: 500, color: '#4A5568', fontSize: 14 }}>Rest day</div>
      </div>
    );
  }

  const groups = {};
  dues.forEach(p => {
    const slot = p.timeOfDay || 'morning';
    if (!groups[slot]) groups[slot] = [];
    groups[slot].push(p);
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {TIME_SLOTS.map(slot => {
        const items = groups[slot.value];
        if (!items) return null;
        return (
          <div key={slot.value}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              marginBottom: 6,
              marginTop: 4,
            }}>
              <span style={{ fontSize: 12, color: '#8896A6' }}>{slot.icon}</span>
              <span style={{
                fontSize: 10,
                fontWeight: 600,
                letterSpacing: '1px',
                textTransform: 'uppercase',
                color: '#8896A6',
                fontFamily: "'JetBrains Mono', monospace",
              }}>{slot.label}</span>
            </div>
            {items.map(p => (
              <div key={p.id} style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '12px 14px',
                marginBottom: 4,
                borderRadius: 12,
                background: colorWithAlpha(p.color, 0.08),
                borderLeft: `3px solid ${p.color}`,
              }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{
                    fontSize: 15,
                    fontWeight: 600,
                    color: '#FFFFFF',
                    lineHeight: 1.3,
                  }}>{p.name}</div>
                  {(p.dose || p.route) && (
                    <div style={{
                      fontSize: 12,
                      color: '#CBD5E1',
                      marginTop: 3,
                    }}>{[p.dose, p.route].filter(Boolean).join(' · ')}</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

function CalendarStrip({ protocols, weekOffset, setWeekOffset, selectedDate, setSelectedDate }) {
  const t = today();
  const startDate = addDays(t, weekOffset * 7);
  const days = Array.from({ length: 7 }, (_, i) => addDays(startDate, i));

  const getDotsForDay = (date) => {
    return protocols
      .filter(p => !p.paused && isDoseDay(p, date))
      .map(p => p.color);
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <button
          onClick={() => setWeekOffset(o => o - 1)}
          style={{
            background: 'none',
            border: 'none',
            color: '#8896A6',
            fontSize: 20,
            padding: '8px 6px',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >‹</button>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(7, 1fr)',
          gap: 3,
          flex: 1,
        }}>
          {days.map((d, i) => {
            const key = dateKey(d);
            const isT = key === dateKey(t);
            const isSel = selectedDate && key === dateKey(selectedDate);
            const dots = getDotsForDay(d);
            const hasDoses = dots.length > 0;
            return (
              <div
                key={i}
                onClick={() => setSelectedDate(d)}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  padding: '8px 0 6px',
                  borderRadius: 12,
                  cursor: 'pointer',
                  background: isSel ? '#1E293B' : 'transparent',
                  border: isSel
                    ? '1px solid #6EE7B7'
                    : isT
                      ? '1px solid #2D3748'
                      : '1px solid transparent',
                  transition: 'all 0.15s',
                }}
              >
                <div style={{
                  fontSize: 10,
                  color: isSel ? '#6EE7B7' : '#8896A6',
                  fontWeight: 600,
                  marginBottom: 4,
                  fontFamily: "'JetBrains Mono', monospace",
                }}>{DAYS_SHORT[d.getDay()]}</div>
                <div style={{
                  fontSize: 14,
                  fontWeight: isT || isSel ? 700 : 500,
                  color: isSel ? '#FFFFFF' : isT ? '#6EE7B7' : hasDoses ? '#CBD5E1' : '#4A5568',
                  marginBottom: 6,
                }}>{d.getDate()}</div>
                <div style={{
                  display: 'flex',
                  gap: 3,
                  justifyContent: 'center',
                  flexWrap: 'wrap',
                  minHeight: 7,
                }}>
                  {dots.slice(0, 4).map((c, j) => (
                    <div key={j} style={{
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      background: c,
                    }} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <button
          onClick={() => setWeekOffset(o => o + 1)}
          style={{
            background: 'none',
            border: 'none',
            color: '#8896A6',
            fontSize: 20,
            padding: '8px 6px',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >›</button>
      </div>
      <div style={{
        textAlign: 'center',
        fontSize: 11,
        color: '#4A5568',
        marginTop: 8,
        fontFamily: "'JetBrains Mono', monospace",
      }}>
        {startDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
        {startDate.getMonth() !== days[6].getMonth() && ` – ${days[6].toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}`}
      </div>
    </div>
  );
}

function SelectedDayPanel({ date, protocols }) {
  if (!date) return null;
  const t = today();
  const isT = dateKey(date) === dateKey(t);
  const label = isT
    ? 'Today'
    : date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });

  const dues = protocols.filter(p => !p.paused && isDoseDay(p, date));

  return (
    <div style={{
      marginTop: 16,
      padding: '18px 16px 16px',
      background: '#111827',
      borderRadius: 16,
      border: '1px solid #2D3748',
    }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 14,
      }}>
        <div style={{
          fontSize: 16,
          fontWeight: 700,
          color: '#FFFFFF',
        }}>{label}</div>
        <div style={{
          fontSize: 11,
          fontFamily: "'JetBrains Mono', monospace",
          color: dues.length > 0 ? '#6EE7B7' : '#4A5568',
          fontWeight: 600,
        }}>
          {dues.length > 0 ? `${dues.length} dose${dues.length > 1 ? 's' : ''}` : 'rest day'}
        </div>
      </div>
      <DayDoses protocols={protocols} date={date} />
    </div>
  );
}

function ProtocolCard({ protocol, onEdit, onTogglePause, onDelete }) {
  const [expanded, setExpanded] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const p = protocol;
  const nextDose = getNextDoseDate(p);
  const slot = TIME_SLOT_MAP[p.timeOfDay] || TIME_SLOT_MAP.morning;

  return (
    <div style={{
      background: '#111827',
      border: '1px solid #2D3748',
      borderRadius: 14,
      marginBottom: 8,
      overflow: 'hidden',
      borderLeft: `3px solid ${p.paused ? '#4A5568' : p.color}`,
      opacity: p.paused ? 0.55 : 1,
      transition: 'opacity 0.2s',
    }}>
      <div
        onClick={() => setExpanded(e => !e)}
        style={{
          display: 'flex',
          alignItems: 'center',
          padding: '14px 14px 14px 16px',
          cursor: 'pointer',
          gap: 12,
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontSize: 15,
            fontWeight: 600,
            color: '#FFFFFF',
          }}>{p.name}</div>
          <div style={{ fontSize: 12, color: '#8896A6', marginTop: 3 }}>
            {[p.dose, getScheduleSummary(p)].filter(Boolean).join(' · ')}
          </div>
        </div>
        {p.paused && (
          <div style={{
            fontSize: 10,
            fontFamily: "'JetBrains Mono', monospace",
            fontWeight: 600,
            letterSpacing: '0.5px',
            padding: '3px 8px',
            borderRadius: 6,
            background: 'rgba(251,191,36,0.15)',
            color: '#FBBF24',
          }}>PAUSED</div>
        )}
        <div style={{
          fontSize: 14,
          color: '#8896A6',
          transition: 'transform 0.2s',
          transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
          flexShrink: 0,
        }}>▾</div>
      </div>

      {expanded && (
        <div style={{ padding: '0 16px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {p.dose && <Row label="Dose" value={p.dose} />}
          {p.route && <Row label="Route" value={p.route} />}
          <Row label="When" value={`${slot.icon} ${slot.label}`} />
          <Row label="Sched" value={getScheduleSummary(p)} />
          {nextDose && (
            <Row label="Next" value={p.paused ? '—' : nextDose.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} />
          )}
          {p.notes && (
            <div style={{ display: 'flex', gap: 8, fontSize: 13 }}>
              <span style={{
                color: '#8896A6',
                flexShrink: 0,
                width: 56,
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 11,
              }}>Notes</span>
              <span style={{ color: '#CBD5E1', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{p.notes}</span>
            </div>
          )}

          <div style={{
            display: 'flex',
            gap: 8,
            marginTop: 6,
            paddingTop: 10,
            borderTop: '1px solid #2D3748',
          }}>
            <ActionBtn label="Edit" color="#CBD5E1" onClick={() => onEdit(p)} />
            <ActionBtn label={p.paused ? 'Resume' : 'Pause'} color="#FBBF24" onClick={() => onTogglePause(p.id)} />
            <ActionBtn
              label={confirmDelete ? 'Confirm' : 'Delete'}
              color="#EF4444"
              onClick={() => confirmDelete ? onDelete(p.id) : setConfirmDelete(true)}
            />
          </div>
          {confirmDelete && (
            <button
              onClick={() => setConfirmDelete(false)}
              style={{
                background: 'none',
                border: 'none',
                color: '#8896A6',
                fontSize: 12,
                cursor: 'pointer',
                padding: '4px 0',
                textAlign: 'center',
              }}
            >cancel</button>
          )}
        </div>
      )}
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div style={{ display: 'flex', gap: 8, fontSize: 13 }}>
      <span style={{
        color: '#8896A6',
        flexShrink: 0,
        width: 56,
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 11,
      }}>{label}</span>
      <span style={{ color: '#CBD5E1' }}>{value}</span>
    </div>
  );
}

function ActionBtn({ label, color, onClick }) {
  return (
    <button
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      style={{
        flex: 1,
        padding: '10px 0',
        borderRadius: 10,
        border: `1px solid ${colorWithAlpha(color, 0.2)}`,
        fontSize: 12,
        fontWeight: 600,
        cursor: 'pointer',
        background: colorWithAlpha(color, 0.08),
        color: color,
        transition: 'all 0.15s',
      }}
    >{label}</button>
  );
}

// ─── Protocol Form ─────────────────────────────────────────────
const emptyForm = () => ({
  name: '',
  dose: '',
  route: '',
  scheduleType: 'daily',
  startDate: dateKey(today()),
  dayOfWeek: 1,
  weeksOfMonth: [0, 1, 2, 3],
  daysOfWeek: [],
  daysOn: 5,
  daysOff: 2,
  timeOfDay: 'morning',
  notes: '',
  paused: false,
});

function ProtocolForm({ initial, onSave, onClose, protocols }) {
  const isEdit = !!initial;
  const [form, setForm] = useState(() => {
    if (initial) return { ...emptyForm(), ...initial };
    return emptyForm();
  });

  const set = (key, val) => setForm(f => ({ ...f, [key]: val }));

  const toggleDow = (day) => {
    const max = form.scheduleType === '2x' ? 2 : form.scheduleType === '3x' ? 3 : 7;
    setForm(f => {
      const arr = f.daysOfWeek || [];
      if (arr.includes(day)) return { ...f, daysOfWeek: arr.filter(d => d !== day) };
      if (arr.length >= max) return f;
      return { ...f, daysOfWeek: [...arr, day].sort((a, b) => a - b) };
    });
  };

  const toggleWom = (week) => {
    setForm(f => {
      const arr = f.weeksOfMonth || [];
      if (arr.includes(week)) return { ...f, weeksOfMonth: arr.filter(w => w !== week) };
      return { ...f, weeksOfMonth: [...arr, week].sort((a, b) => a - b) };
    });
  };

  const canSave = form.name.trim();

  const handleSave = () => {
    if (!canSave) return;
    const color = isEdit ? form.color : assignColor(protocols);
    onSave({
      ...form,
      id: form.id || uid(),
      color,
      name: form.name.trim(),
      dose: form.dose.trim(),
      route: form.route.trim(),
    });
  };

  const inputStyle = {
    width: '100%',
    padding: '12px 14px',
    background: '#1E293B',
    border: '1px solid #2D3748',
    borderRadius: 10,
    color: '#FFFFFF',
    fontSize: 15,
    outline: 'none',
  };

  const labelStyle = {
    fontSize: 11,
    fontWeight: 600,
    letterSpacing: '1px',
    textTransform: 'uppercase',
    color: '#8896A6',
    marginBottom: 6,
    fontFamily: "'JetBrains Mono', monospace",
    display: 'block',
  };

  const chipStyle = (active) => ({
    padding: '9px 14px',
    borderRadius: 10,
    border: active ? '1px solid #6EE7B7' : '1px solid #2D3748',
    background: active ? 'rgba(110,231,183,0.12)' : '#1E293B',
    color: active ? '#6EE7B7' : '#CBD5E1',
    fontSize: 13,
    fontWeight: 500,
    cursor: 'pointer',
    transition: 'all 0.15s',
  });

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.85)',
        backdropFilter: 'blur(8px)',
        zIndex: 200,
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: '#0D1117',
          borderRadius: '20px 20px 0 0',
          width: '100%',
          maxWidth: 520,
          maxHeight: '92vh',
          overflowY: 'auto',
          padding: '24px 20px',
          paddingBottom: 'calc(24px + env(safe-area-inset-bottom, 0))',
          border: '1px solid #2D3748',
          borderBottom: 'none',
        }}
      >
        <div style={{
          fontSize: 18,
          fontWeight: 700,
          color: '#FFFFFF',
          marginBottom: 20,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}>
          <span>{isEdit ? 'Edit Protocol' : 'New Protocol'}</span>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              color: '#8896A6',
              fontSize: 22,
              cursor: 'pointer',
              padding: '4px 8px',
            }}
          >×</button>
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>Name</label>
          <input style={inputStyle} value={form.name} onChange={e => set('name', e.target.value)} placeholder="e.g. BPC-157, Semaglutide" />
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          <div style={{ flex: 1 }}>
            <label style={labelStyle}>Dose</label>
            <input style={inputStyle} value={form.dose} onChange={e => set('dose', e.target.value)} placeholder="250mcg" />
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelStyle}>Route</label>
            <input style={inputStyle} value={form.route} onChange={e => set('route', e.target.value)} placeholder="SubQ abdomen" />
          </div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>Schedule</label>
          <select
            value={form.scheduleType}
            onChange={e => set('scheduleType', e.target.value)}
            style={{
              ...inputStyle,
              appearance: 'none',
              WebkitAppearance: 'none',
              backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8'%3E%3Cpath d='M1 1l5 5 5-5' stroke='%238896A6' fill='none' stroke-width='1.5'/%3E%3C/svg%3E")`,
              backgroundRepeat: 'no-repeat',
              backgroundPosition: 'right 14px center',
              paddingRight: 36,
            }}
          >
            {SCHEDULE_TYPES.map(t => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </div>

        {(form.scheduleType === 'eod' || form.scheduleType === 'custom') && (
          <div style={{ marginBottom: 16 }}>
            <label style={labelStyle}>Start Date</label>
            <input type="date" style={{ ...inputStyle, colorScheme: 'dark' }} value={form.startDate} onChange={e => set('startDate', e.target.value)} />
          </div>
        )}

        {form.scheduleType === 'custom' && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
            <div style={{ flex: 1 }}>
              <label style={labelStyle}>Days On</label>
              <input type="number" min="1" style={{ ...inputStyle, textAlign: 'center', fontFamily: "'JetBrains Mono', monospace" }} value={form.daysOn} onChange={e => set('daysOn', Math.max(1, parseInt(e.target.value) || 1))} />
            </div>
            <div style={{ flex: 1 }}>
              <label style={labelStyle}>Days Off</label>
              <input type="number" min="0" style={{ ...inputStyle, textAlign: 'center', fontFamily: "'JetBrains Mono', monospace" }} value={form.daysOff} onChange={e => set('daysOff', Math.max(0, parseInt(e.target.value) || 0))} />
            </div>
          </div>
        )}

        {form.scheduleType === '1x' && (
          <>
            <div style={{ marginBottom: 16 }}>
              <label style={labelStyle}>Day of Week</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {DAYS_SHORT.map((d, i) => (
                  <button key={i} style={chipStyle(form.dayOfWeek === i)} onClick={() => set('dayOfWeek', i)}>{d}</button>
                ))}
              </div>
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={labelStyle}>Weeks of Month</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {WEEK_LABELS.map((w, i) => (
                  <button key={i} style={chipStyle((form.weeksOfMonth || []).includes(i))} onClick={() => toggleWom(i)}>{w}</button>
                ))}
              </div>
            </div>
          </>
        )}

        {(form.scheduleType === '2x' || form.scheduleType === '3x') && (
          <div style={{ marginBottom: 16 }}>
            <label style={labelStyle}>
              Pick {form.scheduleType === '2x' ? '2' : '3'} Days
              {form.daysOfWeek?.length > 0 && ` (${form.daysOfWeek.length} selected)`}
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {DAYS_SHORT.map((d, i) => (
                <button key={i} style={chipStyle((form.daysOfWeek || []).includes(i))} onClick={() => toggleDow(i)}>{d}</button>
              ))}
            </div>
          </div>
        )}

        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>Time of Day</label>
          <div style={{ display: 'flex', gap: 6 }}>
            {TIME_SLOTS.map(slot => (
              <button
                key={slot.value}
                onClick={() => set('timeOfDay', slot.value)}
                style={{
                  flex: 1,
                  padding: '12px 8px',
                  borderRadius: 12,
                  border: form.timeOfDay === slot.value ? '1px solid #6EE7B7' : '1px solid #2D3748',
                  background: form.timeOfDay === slot.value ? 'rgba(110,231,183,0.12)' : '#1E293B',
                  color: form.timeOfDay === slot.value ? '#FFFFFF' : '#CBD5E1',
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: 'pointer',
                  transition: 'all 0.15s',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <span style={{ fontSize: 16 }}>{slot.icon}</span>
                <span>{slot.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>Notes</label>
          <textarea
            style={{ ...inputStyle, minHeight: 80, resize: 'vertical', lineHeight: 1.5, fontSize: 14 }}
            value={form.notes}
            onChange={e => set('notes', e.target.value)}
            placeholder="Reconstitution info, cycling notes, stack details..."
          />
        </div>

        <button
          onClick={handleSave}
          disabled={!canSave}
          style={{
            width: '100%',
            padding: '14px',
            borderRadius: 12,
            border: 'none',
            background: '#6EE7B7',
            color: '#000',
            fontSize: 15,
            fontWeight: 700,
            cursor: canSave ? 'pointer' : 'default',
            opacity: canSave ? 1 : 0.3,
            transition: 'opacity 0.15s',
          }}
        >
          {isEdit ? 'Save Changes' : 'Add Protocol'}
        </button>
      </div>
    </div>
  );
}

// ─── Main App ──────────────────────────────────────────────────
export default function App() {
  const [protocols, setProtocols] = useState(loadProtocols);
  const [showForm, setShowForm] = useState(false);
  const [editingProtocol, setEditingProtocol] = useState(null);
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDate, setSelectedDate] = useState(() => today());

  useEffect(() => {
    saveProtocols(protocols);
  }, [protocols]);

  const handleSave = (protocol) => {
    setProtocols(prev => {
      const idx = prev.findIndex(p => p.id === protocol.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = protocol;
        return next;
      }
      return [...prev, protocol];
    });
    setShowForm(false);
    setEditingProtocol(null);
  };

  return (
    <div style={{
      maxWidth: 520,
      margin: '0 auto',
      minHeight: '100vh',
      padding: '0 16px env(safe-area-inset-bottom, 0)',
    }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '20px 0 12px',
        position: 'sticky',
        top: 0,
        background: '#000',
        zIndex: 100,
      }}>
        <div style={{ display: 'flex', alignItems: 'baseline' }}>
          <span style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 20,
            fontWeight: 700,
            letterSpacing: '-0.5px',
            color: '#6EE7B7',
          }}>Protocols</span>
          <span style={{
            fontFamily: "'DM Sans', sans-serif",
            fontSize: 11,
            fontWeight: 400,
            color: '#4A5568',
            letterSpacing: '0.5px',
            marginLeft: 8,
          }}>DOSING MANAGER</span>
        </div>
        <button
          onClick={() => { setEditingProtocol(null); setShowForm(true); }}
          style={{
            background: 'rgba(110,231,183,0.1)',
            border: '1px solid rgba(110,231,183,0.25)',
            borderRadius: 10,
            color: '#6EE7B7',
            fontSize: 22,
            width: 40,
            height: 40,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            fontWeight: 300,
          }}
        >+</button>
      </div>

      <SectionLabel>Schedule</SectionLabel>
      <CalendarStrip
        protocols={protocols}
        weekOffset={weekOffset}
        setWeekOffset={setWeekOffset}
        selectedDate={selectedDate}
        setSelectedDate={setSelectedDate}
      />

      <SelectedDayPanel date={selectedDate} protocols={protocols} />

      <SectionLabel>Protocols</SectionLabel>
      {protocols.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '48px 24px' }}>
          <div style={{ fontSize: 36, marginBottom: 12, color: '#4A5568' }}>⬡</div>
          <div style={{ fontSize: 14, fontWeight: 500, color: '#8896A6', marginBottom: 6 }}>No protocols yet</div>
          <div style={{ fontSize: 12, color: '#4A5568' }}>Tap + to add your first protocol</div>
        </div>
      ) : (
        protocols.map(p => (
          <ProtocolCard
            key={p.id}
            protocol={p}
            onEdit={(protocol) => { setEditingProtocol(protocol); setShowForm(true); }}
            onTogglePause={(id) => setProtocols(prev => prev.map(pr => pr.id === id ? { ...pr, paused: !pr.paused } : pr))}
            onDelete={(id) => setProtocols(prev => prev.filter(pr => pr.id !== id))}
          />
        ))
      )}

      <div style={{ height: 32 }} />

      {showForm && (
        <ProtocolForm
          initial={editingProtocol}
          onSave={handleSave}
          onClose={() => { setShowForm(false); setEditingProtocol(null); }}
          protocols={protocols}
        />
      )}
    </div>
  );
}

function SectionLabel({ children }) {
  return (
    <div style={{
      fontSize: 11,
      fontWeight: 600,
      letterSpacing: '1.5px',
      textTransform: 'uppercase',
      color: '#8896A6',
      margin: '24px 0 10px',
      fontFamily: "'JetBrains Mono', monospace",
    }}>{children}</div>
  );
}
