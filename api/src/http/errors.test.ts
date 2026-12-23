import type { Request, Response } from 'express'
import { describe, expect, it } from 'vitest'
import { AppError, type ErrorCode } from '../domain/errors'
import { errorHandler } from './errors'

const CONTRACT: [ErrorCode, number][] = [
  ['validation_error', 422],
  ['unauthorized', 401],
  ['invalid_credentials', 401],
  ['forbidden', 403],
  ['not_found', 404],
  ['email_taken', 409],
  ['invalid_transition', 409],
  ['file_too_large', 413],
  ['unsupported_type', 415],
]

function respostaPara(err: unknown) {
  const recebido: { status?: number; body?: unknown } = {}
  const res = {
    status(status: number) {
      recebido.status = status
      return res
    },
    json(body: unknown) {
      recebido.body = body
      return res
    },
  }
  errorHandler(err, {} as Request, res as unknown as Response, () => {})
  return recebido
}

describe('errorHandler', () => {
  it.each(CONTRACT)('%s responde %i', (code, status) => {
    expect(respostaPara(new AppError(code, 'mensagem'))).toEqual({ status, body: { error: code, message: 'mensagem' } })
  })

  it('traduz o JSON malformado do Express e o erro do multer', () => {
    const json = Object.assign(new SyntaxError('x'), { type: 'entity.parse.failed' })
    expect(respostaPara(json)).toEqual({ status: 400, body: { error: 'bad_request', message: 'JSON inválido' } })
    const multer = Object.assign(new Error('Unexpected field'), { name: 'MulterError' })
    expect(respostaPara(multer)).toEqual({ status: 422, body: { error: 'validation_error', message: 'Unexpected field' } })
  })
})
