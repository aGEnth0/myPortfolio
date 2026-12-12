import { useEffect, useState } from 'react'
import { getImage } from '../lib/db'

/** An object URL for an image stored in IndexedDB, revoked when no longer used. */
export function useImageUrl(imageId: string | null | undefined): string | undefined {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    setUrl(undefined)
    if (!imageId) return
    let objectUrl: string | undefined
    let alive = true
    getImage(imageId).then((blob) => {
      if (!alive || !blob) return
      objectUrl = URL.createObjectURL(blob)
      setUrl(objectUrl)
    })
    return () => {
      alive = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [imageId])
  return url
}
