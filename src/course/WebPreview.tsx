import type { CSSProperties } from 'react'
import web from './web.json'

type Scene = { id: string; variant: number; step: number }
const teal = '#00695e',
  violet = '#6744ba'
const tile: CSSProperties = {
  background: teal,
  color: 'white',
  padding: '3px 9px',
  borderRadius: 5,
  textAlign: 'center',
  fontWeight: 650,
}
const row: CSSProperties = { display: 'flex', gap: 6, alignItems: 'center' }
const cell = (text: string, style: CSSProperties = {}) => (
  <span key={text} style={{ ...tile, ...style }}>
    {text}
  </span>
)

const photo =
  'url("data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="80" viewBox="0 0 160 80"><rect width="160" height="80" fill="#abe0ff"/><circle cx="130" cy="21" r="13" fill="#ffb237"/><path d="M0 72L55 7L114 80H0Z" fill="#5953b6"/><path d="M25 80L90 27L146 80Z" fill="#126c87"/><path d="M0 62Q45 50 100 65T160 49V80H0Z" fill="#048469"/></svg>',
  ) +
  '")'
function Selector({ labels, match }: { labels: string[]; match: string }) {
  return (
    <div className="web-select">
      {labels.map((label, i) => {
        const letter = 'ABC'[i],
          on = match.includes(letter)
        return (
          <div key={i} style={{ ...row, ...(on ? { background: '#c5f2e7', color: '#005449' } : {}) }}>
            {cell(letter, { background: on ? teal : '#65758c' })}
            <code>{label}</code>
            <b>{on ? '✓' : ''}</b>
          </div>
        )
      })}
    </div>
  )
}
function Example({ id, variant: v, step: i }: Scene) {
  const a = i > 0,
    b = i === 2
  switch (id) {
    case 'web-meta':
      return (
        <div
          style={{
            width: 230,
            border: '1px solid #becad9',
            background: 'white',
            borderRadius: 9,
            overflow: 'hidden',
          }}
        >
          <div style={{ background: '#dfe8f3', padding: '4px 10px' }}>
            ▤ {v ? (b ? 'ok.html' : 'start.html') : 'Лапа'}
          </div>
          <div style={{ padding: 14, minHeight: 52, fontSize: 18, fontWeight: 700 }}>
            {v ? ['Переход через 5 с', 'Ожидание…', 'Готово'][i] : b ? 'Приём врача' : ''}
          </div>
          {!v && a && (
            <div style={{ fontSize: 12, padding: '6px 10px', background: '#d5f4ed' }}>
              В head · Запись на приём
            </div>
          )}
        </div>
      )
    case 'web-tables':
      return (
        <table>
          <thead>
            <tr>
              <th>День</th>
              <th>Пара</th>
            </tr>
          </thead>
          <tbody>
            {a && (
              <tr>
                <td rowSpan={v ? 2 : 1}>{v ? 'Вт' : 'Пн'}</td>
                <td>{v ? 'HTML' : 'CSS'}</td>
              </tr>
            )}
            {b && (
              <tr>
                <td colSpan={v ? 1 : 2} style={{ background: '#c5f2e7' }}>
                  {v ? 'CSS' : 'Перерыв'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )
    case 'web-maps':
      return (
        <svg width="200" height="90" viewBox="0 0 200 90" role="img" aria-label="Область на панели 200 × 90">
          <rect width="200" height="90" fill="#dbe5f0" />
          <path d="M0 90V1H200" fill="none" stroke="#435674" strokeWidth="2" />
          <text x="4" y="13" fontSize="11" fill="#40506a">
            0, 0
          </text>
          {a && (
            <g stroke={teal} strokeWidth="2" fill="#90dbca">
              {v ? <rect x="90" y="20" width="90" height="50" /> : <circle cx="50" cy="45" r="24" />}
            </g>
          )}
          {b && (
            <circle
              cx={v ? 110 : 60}
              cy={v ? 80 : 45}
              r="5"
              stroke="white"
              strokeWidth="2"
              fill={v ? '#c83232' : violet}
            />
          )}
        </svg>
      )
    case 'web-frames':
      return (
        <div
          style={{
            display: 'grid',
            width: '100%',
            gridTemplateColumns: '30% 70%',
            height: 94,
            textAlign: 'center',
            border: '1px solid #899bb4',
          }}
        >
          <div style={{ background: '#c6d6ef', paddingTop: 12 }}>
            {v || a ? 'Меню' : ''}
            {!!v && a && (
              <div style={{ fontSize: 11, color: violet, textDecoration: 'underline' }}>Новости</div>
            )}
          </div>
          <div style={{ background: 'white', paddingTop: 12 }}>
            {v ? (b ? 'Новости' : 'Главная') : b ? 'Главная' : ''}
          </div>
        </div>
      )
    case 'web-css':
      return (
        <span
          style={{
            fontSize: 26,
            fontWeight: !v && b ? 'bold' : 'normal',
            color: v && b ? 'purple' : a ? 'teal' : 'inherit',
          }}
        >
          Афиша
        </span>
      )
    case 'web-selectors':
      return v ? (
        <Selector
          labels={['class="card"', 'class="active"', 'class="card active"']}
          match={['AC', 'ABC', 'C'][i]}
        />
      ) : (
        <Selector labels={['<p class="note">', '<div class="note">', '<p>']} match={['AC', 'AB', 'A'][i]} />
      )
    case 'web-attr':
      return v ? (
        <Selector labels={['box', 'red box', 'toolbox']} match={['ABC', 'AB', 'A'][i]} />
      ) : (
        <Selector
          labels={['https://a.ru/x.pdf', '/x.pdf', 'https://a.ru/x.png']}
          match={['AC', 'AB', 'A'][i]}
        />
      )
    case 'web-comb':
      return v ? (
        <Selector labels={['h2 → p A', 'span → p B']} match={['A', 'AB', 'B'][i]} />
      ) : (
        <Selector
          labels={['.parent → p A', '.parent → section → p B', '.parent → p C']}
          match={['ABC', 'AC', 'B'][i]}
        />
      )
    case 'web-pseudo':
      return v ? (
        <Selector labels={['2 · p A', '3 · p B']} match={['', 'A', 'B'][i]} />
      ) : (
        cell('Отправить', {
          background: b ? 'white' : a ? '#482673' : violet,
          color: b ? violet : 'white',
          outline: b ? '3px solid #00796b' : 'none',
          outlineOffset: 3,
          padding: '8px 18px',
          transform: i === 1 ? 'translateY(3px)' : 'none',
          boxShadow: i === 0 ? '0 4px #432188' : 'none',
        })
      )
    case 'web-elements':
      return v ? (
        <span style={{ fontSize: 24 }}>
          {a && '★ '}Зачёт{b && '!'}
        </span>
      ) : (
        <div className={'web-initial ' + (a ? 'letter ' : '') + (b ? 'line' : '')}>План занятия</div>
      )
    case 'web-text':
      return v ? (
        <span
          style={{
            fontSize: 22,
            fontStyle: 'italic',
            fontWeight: a ? 'bold' : 'normal',
            fontVariant: b ? 'small-caps' : 'normal',
          }}
        >
          Веб-дизайн
        </span>
      ) : (
        <div style={{ fontSize: b ? 20 : 16, lineHeight: a ? 1.5 : 'normal', background: '#d0e7fb' }}>
          Первая строка
          <br />
          Вторая строка
        </div>
      )
    case 'web-cursor': {
      const cursor = v ? ['default', 'progress', 'wait'][i] : ['pointer', 'crosshair', 'nw-resize'][i]
      return (
        <div style={{ display: 'grid', justifyItems: 'center', minWidth: 140, cursor, padding: 8 }}>
          <svg
            viewBox="0 0 56 56"
            width="52"
            height="52"
            aria-hidden="true"
            fill="none"
            stroke="#243656"
            strokeWidth="3"
            strokeLinejoin="round"
          >
            {v ? (
              <>
                {!b && <path d="M6 4V43L15 34L22 51L29 48L21 30H35Z" fill="white" />}
                {a && (
                  <g transform={b ? 'translate(28 28) scale(1.7)' : 'translate(42 14)'}>
                    <circle r="10" stroke="#b4cbe0" />
                    <path d="M0 -10A10 10 0 0 1 10 0" stroke={teal} />
                  </g>
                )}
              </>
            ) : b ? (
              <path d="M9 9L47 47M9 27V9H27M47 29V47H29" />
            ) : a ? (
              <path d="M28 3V53M3 28H53" />
            ) : (
              <path
                fill="white"
                d="M20 50L6 30Q3 22 12 25L19 32V8Q23 0 27 8V23V19Q31 13 34 19V24V21Q38 16 41 22V26Q46 21 49 27V39L42 50Z"
              />
            )}
          </svg>
          <code>{cursor}</code>
        </div>
      )
    }
    case 'web-display':
      return v ? (
        <div style={row}>
          {cell('A')}
          {cell('B', { visibility: a ? 'hidden' : 'visible', display: b ? 'none' : 'inline-block' })}
          {cell('C')}
        </div>
      ) : (
        <div style={{ width: '100%', textAlign: 'center' }}>
          До{' '}
          <span
            style={{
              ...tile,
              display: b ? 'inline-block' : a ? 'block' : 'inline',
              width: b ? 90 : undefined,
            }}
          >
            центр
          </span>{' '}
          после
        </div>
      )
    case 'web-box':
      return (
        <div style={{ display: 'grid', justifyItems: 'center', gap: 6 }}>
          <div
            style={{
              boxSizing: v ? 'border-box' : 'content-box',
              width: 100,
              border: b ? '2px solid #583e92' : 'none',
              background: '#ffd57f',
              padding: a ? 10 : 0,
            }}
          >
            <div style={{ color: 'white', textAlign: 'center', background: '#2464ad', lineHeight: '32px' }}>
              {v ? [100, 80, 76][i] : 100}px
            </div>
          </div>
          <b>↔ {v ? 100 : [100, 120, 124][i]}px</b>
        </div>
      )
    case 'web-float':
      return (
        <div style={{ width: 232, lineHeight: '20px', fontSize: 13, display: 'flow-root' }}>
          <div
            style={{
              width: 76,
              height: 52,
              backgroundImage: photo,
              backgroundSize: 'cover',
              float: v ? 'left' : b ? 'right' : a ? 'left' : 'none',
              marginRight: v || i === 1 ? 10 : 0,
              marginLeft: !v && b ? 10 : 0,
            }}
          />
          {v ? (
            <>
              Описание фото
              <div style={{ fontWeight: 700, color: violet, clear: b ? 'both' : a ? 'right' : 'none' }}>
                Новая глава
              </div>
            </>
          ) : (
            <>Фотография рядом с текстом статьи. Строки заполняют всё свободное место.</>
          )}
        </div>
      )
    case 'web-position':
      return v ? (
        <div style={{ width: 178, height: 88, background: '#cbdcf8', position: 'relative' }}>
          {cell('★', {
            background: violet,
            position: a ? 'absolute' : 'static',
            right: 0,
            bottom: b ? 0 : undefined,
          })}
        </div>
      ) : (
        <div style={{ ...row, gap: 30 }}>
          <div style={{ outline: '1px dashed #536782' }}>
            {cell('A', {
              position: a ? 'relative' : 'static',
              left: a ? 15 : 0,
              top: b ? -5 : 0,
              display: 'block',
            })}
          </div>
          {cell('B', { background: violet })}
        </div>
      )
    case 'web-flex':
      return (
        <div
          style={{
            display: 'flex',
            width: '100%',
            background: '#d6e5f7',
            height: 114,
            flexDirection: v ? 'column' : 'row',
            alignItems: v && b ? 'center' : 'flex-start',
            justifyContent: v
              ? a
                ? 'center'
                : 'flex-start'
              : b
                ? 'space-evenly'
                : a
                  ? 'space-between'
                  : 'flex-start',
          }}
        >
          {['A', 'B', 'C'].map((l, k) =>
            cell(l, { width: 40, height: 30, background: [teal, violet, '#2057a2'][k] }),
          )}
        </div>
      )
    case 'web-color':
      return v ? (
        <div
          style={{
            background: 'repeating-linear-gradient(45deg, #bed0db 0 9px,#eff7ff 9px 18px)',
            width: '100%',
          }}
        >
          {bannerColor(b, i)}
        </div>
      ) : (
        bannerHsl(i)
      )
    case 'web-bg':
      return (
        <div
          style={{
            width: v ? 200 : 106,
            height: v ? 46 : 106,
            backgroundImage: photo,
            backgroundSize: v ? '60px 46px' : ['80px auto', 'contain', 'cover'][i],
            backgroundRepeat: v ? ['no-repeat', 'space no-repeat', 'round no-repeat'][i] : 'no-repeat',
            backgroundPosition: v ? 'left top' : 'center',
            backgroundColor: '#ccd8e7',
            outline: '1px dashed #657490',
          }}
        />
      )
    case 'web-grad':
      return (
        <div
          style={{
            width: '100%',
            height: 100,
            borderRadius: 6,
            backgroundImage: web.find((c) => c.id === id)!.demos[v].lines[i][0],
          }}
        />
      )
    default:
      return null
  }
}
function bannerColor(b: boolean, i: number) {
  return (
    <div
      style={{
        background: b ? 'rgba(0,95,160,0.5)' : 'rgb(0,95,160)',
        opacity: i === 1 ? 0.5 : 1,
        color: 'white',
        padding: 24,
        textAlign: 'center',
        fontSize: 24,
        fontWeight: 800,
      }}
    >
      Текст
    </div>
  )
}
function bannerHsl(i: number) {
  return (
    <div
      style={{
        ...tile,
        width: '100%',
        padding: 28,
        background: ['hsl(0,100%,50%)', 'hsl(120,100%,50%)', 'hsl(120,0%,50%)'][i],
      }}
    />
  )
}
export function WebPreview(props: Scene) {
  return (
    <div className="web-preview">
      <div className="between small">
        <span>Результат</span>
        <span>Шаг {props.step + 1}</span>
      </div>
      <div className="web-paper">
        <Example {...props} />
      </div>
    </div>
  )
}
