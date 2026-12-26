interface ErrorDetails {
  code: string | null
  message: string | null
}

function getErrorDetails(error: unknown): ErrorDetails {
  if (typeof error !== 'object' || error === null) {
    return { code: null, message: null }
  }

  const details = error as { code?: unknown; message?: unknown }
  return {
    code: typeof details.code === 'string' ? details.code : null,
    message: typeof details.message === 'string' ? details.message : null,
  }
}

export function logErrorCodeMessage(context: string, error: unknown): void {
  const { code, message } = getErrorDetails(error)
  console.error(context, { code, message })
}
