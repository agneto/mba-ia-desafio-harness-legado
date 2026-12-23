import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import type { Attachment } from '../domain/attachment'
import { AppError } from '../domain/errors'
import type { Ticket } from '../domain/ticket'
import type { CurrentUser } from '../domain/user'
import type { AttachmentRepository } from '../repositories/attachment-repository'
import { AttachmentService } from './attachment-service'

const ticket: Ticket = {
  id: 't1',
  title: 'Chamado',
  description: 'Descrição do chamado',
  status: 'open',
  category: null,
  priority: null,
  triageStatus: 'pending',
  customerId: 'c1',
  assigneeId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
}

const fakeTickets = {
  async getById(user: CurrentUser, id: string) {
    if (id !== ticket.id || (user.role === 'customer' && user.id !== ticket.customerId)) {
      throw new AppError('not_found', 'Chamado não encontrado')
    }
    return ticket
  },
}

class FakeAttachmentRepository implements AttachmentRepository {
  items: Attachment[] = []

  async create(data: Omit<Attachment, 'id' | 'createdAt'>) {
    const attachment = { id: `att${this.items.length + 1}`, createdAt: new Date(), ...data }
    this.items.push(attachment)
    return attachment
  }

  async findById(id: string) {
    return this.items.find((a) => a.id === id) ?? null
  }
}

const owner: CurrentUser = { id: 'c1', role: 'customer' }
const intruder: CurrentUser = { id: 'c2', role: 'customer' }
const note = { originalName: 'a.txt', mimeType: 'text/plain', sizeBytes: 3, content: Buffer.from('oi\n') }

describe('AttachmentService', () => {
  const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'anexos-'))
  const service = new AttachmentService(new FakeAttachmentRepository(), fakeTickets, uploadDir)

  afterAll(() => fs.rmSync(uploadDir, { recursive: true, force: true }))

  it('exige arquivo', async () => {
    await expect(service.upload(owner, 't1', undefined)).rejects.toMatchObject({ code: 'validation_error' })
  })

  it('recusa arquivo maior que 5 MB', async () => {
    const file = { ...note, sizeBytes: 5 * 1024 * 1024 + 1 }
    await expect(service.upload(owner, 't1', file)).rejects.toMatchObject({ code: 'file_too_large' })
  })

  it('recusa tipo não suportado', async () => {
    const file = { ...note, mimeType: 'image/gif' }
    await expect(service.upload(owner, 't1', file)).rejects.toMatchObject({ code: 'unsupported_type' })
  })

  it('não deixa outro cliente enviar', async () => {
    await expect(service.upload(intruder, 't1', note)).rejects.toMatchObject({ code: 'not_found' })
  })

  it('grava na pasta recebida e só o dono baixa', async () => {
    const created = await service.upload(owner, 't1', note)
    const { filePath } = await service.getForDownload(owner, created.id)
    expect(path.dirname(filePath)).toBe(uploadDir)
    expect(fs.readFileSync(filePath, 'utf8')).toBe('oi\n')
    await expect(service.getForDownload(intruder, created.id)).rejects.toMatchObject({
      code: 'not_found',
      message: 'Anexo não encontrado',
    })
  })
})
