import { z } from 'zod'
import { LocalizedError } from './messages.ts'

export const coverFileTypes = ['image/jpeg', 'image/png', 'image/webp']
export const coverUrlSchema = z.union([z.url({ protocol: /^https$/ }), z.literal('')])

const prefix = 'data:image/jpeg;base64,'
const maxLength = prefix.length + 4 * Math.floor(256 * 1024 / 3)
const embeddedCover = z.templateLiteral([prefix + '/9j/', z.base64()])
  .refine(value => value.length <= maxLength && (value.length - prefix.length) % 4 === 0)
export const artworkSchema = z.union([embeddedCover, coverUrlSchema])

export async function readCover(file: File) {
  if (!coverFileTypes.includes(file.type)) {
    throw new LocalizedError('请选择 JPEG、PNG 或 WebP 图片。', 'Choose a JPEG, PNG, or WebP image.')
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new LocalizedError('请选择不超过 20 MB 的图片。', 'Choose an image up to 20 MB.')
  }
  const image = await createImageBitmap(file)
  try {
    if (image.width * image.height > 50_000_000) {
      throw new LocalizedError('请选择不超过 5000 万像素的图片。', 'Choose an image up to 50 megapixels.')
    }
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')!
    const longest = Math.max(image.width, image.height)
    // 每次从原图缩放，保留宽高比例，并限制同步时每张封面的大小。
    for (let size = Math.min(longest, 1000); size >= 1; size = Math.floor(size * 0.8)) {
      canvas.width = Math.max(1, Math.round(image.width * size / longest))
      canvas.height = Math.max(1, Math.round(image.height * size / longest))
      context.fillStyle = '#191a1c'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.imageSmoothingQuality = 'high'
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      const data = canvas.toDataURL('image/jpeg', 0.88)
      if (data.length <= maxLength) return embeddedCover.parse(data)
    }
    throw new LocalizedError('无法压缩这张图片。', 'Could not compress this image.')
  } finally {
    image.close()
  }
}
