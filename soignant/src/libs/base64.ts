// Le contenu d'un fichier en base64 nu, par paquets : `String.fromCharCode` sur tout un PDF
// dépasserait la pile d'appels.
export const toBase64 = async (file: Blob) => {
  const bytes = new Uint8Array(await file.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}
