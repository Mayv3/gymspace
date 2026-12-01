// En el celular abre el menú de compartir (Instagram, WhatsApp…); si no se puede, descarga el PNG.
export async function compartirBlob(blob: Blob, anio: number) {
  const nombreArchivo = `gymspace-rewind-${anio}.png`
  const archivo = new File([blob], nombreArchivo, { type: "image/png" })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.share && nav.canShare?.({ files: [archivo] })) {
    try {
      await nav.share({ files: [archivo], title: `Mi ${anio} en Gymspace` })
      return "compartido" as const
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return "cancelado" as const
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = nombreArchivo
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return "descargado" as const
}
