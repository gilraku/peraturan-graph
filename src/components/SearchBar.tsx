'use client'
import { useState, useEffect, type FormEvent } from 'react'
import { X } from 'lucide-react'

interface Props {
  onSearch: (query: string) => void
  isLoading: boolean
  initialValue?: string
}

const SUGGESTIONS = [
  'reklamasi hutan',
  'keselamatan kerja',
  'lingkungan hidup',
  'izin tambang',
  'pengelolaan limbah',
]

export default function SearchBar({ onSearch, isLoading, initialValue = '' }: Props) {
  const [value, setValue] = useState(initialValue)

  useEffect(() => {
    setValue(initialValue)
  }, [initialValue])

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const q = value.trim()
    if (q) onSearch(q)
  }

  function handleClear() {
    setValue('')
  }

  const isInputEmpty = !value.trim()

  return (
    <div className="w-full">
      <form onSubmit={handleSubmit} className="flex gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            disabled={isLoading}
            autoComplete="off"
            spellCheck={false}
            style={{
              width: '100%',
              padding: '0.625rem 2.5rem 0.625rem 0.875rem',
              borderRadius: '8px',
              border: '1px solid var(--border)',
              background: 'transparent',
              color: 'var(--foreground)',
              fontSize: '0.875rem',
              outline: 'none',
              transition: 'border-color 150ms',
              opacity: isLoading ? 0.5 : 1,
              cursor: isLoading ? 'not-allowed' : 'text',
            }}
            onFocus={(e) => { e.currentTarget.style.borderColor = '#4a4845' }}
            onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--border)' }}
          />
          {value && !isLoading && (
            <button
              type="button"
              onClick={handleClear}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded cursor-pointer active:scale-[0.96] transition-[color,transform] duration-100"
              style={{ color: 'var(--muted)' }}
              aria-label="Hapus"
              onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--foreground)' }}
              onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--muted)' }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <button
          type="submit"
          disabled={isLoading || isInputEmpty}
          className="active:scale-[0.96] transition-[opacity,transform] duration-100 cursor-pointer"
          style={{
            padding: '0.625rem 1.125rem',
            borderRadius: '8px',
            background: 'var(--foreground)',
            color: 'var(--background)',
            fontSize: '0.875rem',
            fontWeight: 500,
            border: 'none',
            opacity: isLoading || isInputEmpty ? 0.35 : 1,
            cursor: isLoading || isInputEmpty ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            minWidth: '4.5rem',
          }}
        >
          {isLoading ? (
            <span
              style={{
                width: '14px',
                height: '14px',
                borderRadius: '50%',
                border: '2px solid var(--background)',
                borderTopColor: 'transparent',
                animation: 'spin 0.7s linear infinite',
                display: 'inline-block',
              }}
            />
          ) : (
            'Cari'
          )}
        </button>
      </form>

      {!initialValue && (
        <div className="flex items-center gap-0 mt-3 flex-wrap" style={{ color: 'var(--muted)', fontSize: '0.8125rem' }}>
          {SUGGESTIONS.map((s, idx) => (
            <span key={s} className="flex items-center">
              {idx > 0 && (
                <span className="mx-2" style={{ opacity: 0.35 }}>·</span>
              )}
              <button
                onClick={() => { setValue(s); onSearch(s) }}
                disabled={isLoading}
                className="cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 transition-[color] duration-150"
                style={{ color: 'var(--muted)', background: 'none', border: 'none', padding: 0 }}
                onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--foreground)' }}
                onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--muted)' }}
              >
                {s}
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
