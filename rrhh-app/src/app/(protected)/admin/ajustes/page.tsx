'use client'

import { useState, useEffect, useRef } from 'react'
import { Etiquetas } from '@/components/ui/etiquetas'

export default function AjustesPage() {
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [msg, setMsg] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    fetch('/api/config/logo').then(r => r.json()).then(d => {
      if (d.logo) setLogoUrl(d.logo)
    })
  }, [])

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 200_000) { setMsg('El archivo debe pesar menos de 200KB'); return }

    setUploading(true)
    setMsg('')
    const fd = new FormData()
    fd.append('logo', file)
    const res = await fetch('/api/config/logo', { method: 'POST', body: fd })
    if (res.ok) {
      setMsg('Logo actualizado')
      const reader = new FileReader()
      reader.onload = () => setLogoUrl(reader.result as string)
      reader.readAsDataURL(file)
    } else {
      setMsg('Error al subir el logo')
    }
    setUploading(false)
  }

  return (
    <div className="space-y-4 px-4 pt-2 pb-8 md:px-7 md:pt-5 md:pb-8">
      <h1 className="text-2xl leading-tight font-medium tracking-[-0.025em]">Ajustes del sistema</h1>

      <div className="max-w-2xl bg-card rounded-2xl border border-border p-5 shadow-tarjeta">
        <h2 className="text-base font-semibold text-foreground mb-1">Logo de la empresa</h2>
        <p className="text-sm text-muted-foreground mb-4">
          Subi una imagen PNG de hasta 200KB. Se muestra en el sidebar.
        </p>

        <div className="flex items-center gap-6">
          <div className="w-48 h-20 border-2 border-dashed border-input rounded-lg flex items-center justify-center bg-muted overflow-hidden">
            {logoUrl ? (
              <img src={logoUrl} alt="Logo" className="max-h-16 max-w-44 object-contain" />
            ) : (
              <span className="text-sm text-muted-foreground">Sin logo</span>
            )}
          </div>

          <div>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={handleUpload}
              className="hidden"
            />
            <button
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="px-4 py-2 bg-primary text-primary-foreground text-sm font-semibold rounded-[10px] hover:bg-primary-hover disabled:opacity-50 active:scale-[0.97]"
            >
              <Etiquetas actual={uploading ? 'Subiendo...' : 'Cambiar logo'} todas={['Subiendo...', 'Cambiar logo']} />
            </button>
            {msg && <p className="text-sm mt-2 text-success-text">{msg}</p>}
          </div>
        </div>
      </div>
    </div>
  )
}
