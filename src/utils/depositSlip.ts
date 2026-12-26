export const MAX_DEPOSIT_SLIP_BYTES = 5 * 1024 * 1024
export const MAX_DEPOSIT_IMAGE_SIDE = 2000
export const DEPOSIT_IMAGE_JPEG_QUALITY = 0.8

export type DepositSlipExtension = 'jpg' | 'png' | 'pdf'

export type DepositSlipValidation =
  | { valid: true; extension: DepositSlipExtension }
  | { valid: false; reason: 'type' | 'size' | 'empty' }

export type ImageCompressor = (file: File, maxSide: number, quality: number) => Promise<Blob>

const extensionByMimeType: Record<string, DepositSlipExtension> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'application/pdf': 'pdf',
}

export function getDepositSlipExtension(file: Pick<File, 'name' | 'type'>): DepositSlipExtension | null {
  const extension = extensionByMimeType[file.type]
  const fileExtension = file.name.split('.').pop()?.toLowerCase()
  const extensionMatches = extension === 'jpg'
    ? fileExtension === 'jpg' || fileExtension === 'jpeg'
    : fileExtension === extension

  return extension && extensionMatches ? extension : null
}

export function validateDepositSlip(file: Pick<File, 'name' | 'type' | 'size'>): DepositSlipValidation {
  const extension = getDepositSlipExtension(file)
  if (!extension) {
    return { valid: false, reason: 'type' }
  }

  if (file.size < 1) return { valid: false, reason: 'empty' }
  if (file.size > MAX_DEPOSIT_SLIP_BYTES) return { valid: false, reason: 'size' }

  return { valid: true, extension }
}

export function fitImageDimensions(width: number, height: number, maxSide = MAX_DEPOSIT_IMAGE_SIDE) {
  if (width < 1 || height < 1 || maxSide < 1) throw new Error('Invalid image dimensions.')
  const ratio = Math.min(1, maxSide / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  }
}

async function compressImageToJpeg(file: File, maxSide: number, quality: number): Promise<Blob> {
  const image = await createImageBitmap(file)
  try {
    const dimensions = fitImageDimensions(image.width, image.height, maxSide)
    const canvas = document.createElement('canvas')
    canvas.width = dimensions.width
    canvas.height = dimensions.height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Unable to create an image canvas.')
    context.drawImage(image, 0, 0, dimensions.width, dimensions.height)

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => {
        if (blob) resolve(blob)
        else reject(new Error('Unable to encode a JPEG image.'))
      }, 'image/jpeg', quality)
    })
  } finally {
    image.close()
  }
}

export async function shrinkDepositSlipImage(
  file: File,
  compress: ImageCompressor = compressImageToJpeg,
): Promise<File> {
  if (file.type !== 'image/jpeg' && file.type !== 'image/png') {
    throw new Error('Unsupported deposit slip image type.')
  }

  const blob = await compress(file, MAX_DEPOSIT_IMAGE_SIDE, DEPOSIT_IMAGE_JPEG_QUALITY)
  const nameWithoutExtension = file.name.replace(/\.[^.]+$/, '') || 'deposit-slip'
  return new File([blob], `${nameWithoutExtension}.jpg`, {
    type: 'image/jpeg',
    lastModified: file.lastModified,
  })
}

export function createDepositSlipObjectPath(
  userId: string,
  orderId: string,
  extension: DepositSlipExtension,
  fileId: string,
): string {
  if (!userId || userId.includes('/') || !orderId || orderId.includes('/') || !fileId || fileId.includes('/')) {
    throw new Error('Invalid deposit slip path segment.')
  }
  return `${userId}/${orderId}/${fileId}.${extension}`
}
