import { ChevronDown } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { LANGUAGES } from './languages'
import { STYLE_OPTIONS, type DisplayStyle } from './settings'

export function Switch({
  checked,
  onChange,
  label,
  hint,
  disabled,
}: {
  checked: boolean
  onChange: (value: boolean) => void
  label: ReactNode
  hint?: ReactNode
  disabled?: boolean
}) {
  const id = useId()
  return (
    <label className="ui-switch-row" htmlFor={id} data-disabled={disabled ? '' : undefined}>
      <span className="ui-switch-text">
        <span className="ui-switch-label">{label}</span>
        {hint && <span className="ui-switch-hint">{hint}</span>}
      </span>
      <input
        id={id}
        type="checkbox"
        role="switch"
        className="ui-switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  )
}

export function LanguageSelect({
  value,
  onChange,
  id,
}: {
  value: string
  onChange: (value: string) => void
  id?: string
}) {
  return (
    <span className="ui-select">
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.name}
          </option>
        ))}
      </select>
      <ChevronDown size={15} strokeWidth={2} aria-hidden="true" />
    </span>
  )
}

export function StylePicker({ value, onChange }: { value: DisplayStyle; onChange: (value: DisplayStyle) => void }) {
  const name = useId()
  return (
    <div className="ui-style-picker" role="radiogroup" aria-label="译文样式">
      {STYLE_OPTIONS.map((opt) => (
        <label key={opt.id} className="ui-style-option" data-checked={value === opt.id ? '' : undefined}>
          <input
            type="radio"
            name={name}
            value={opt.id}
            checked={value === opt.id}
            onChange={() => onChange(opt.id)}
          />
          <span className="ui-style-preview" aria-hidden="true">
            <span className="ui-style-src">Hello</span>
            <span className={`ui-style-dst ui-style-${opt.id}`}>你好</span>
          </span>
          <span className="ui-style-name">{opt.label}</span>
        </label>
      ))}
    </div>
  )
}
