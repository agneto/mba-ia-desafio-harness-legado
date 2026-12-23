import { describe, expect, it } from 'vitest'
import type { User } from '../domain/user'
import type { NewUser, UserRepository } from '../repositories/user-repository'
import { AuthService } from './auth-service'

class FakeUserRepository implements UserRepository {
  users: User[] = []

  async findById(id: string) {
    return this.users.find((u) => u.id === id) || null
  }

  async findByEmail(email: string) {
    return this.users.find((u) => u.email === email) || null
  }

  async create(data: NewUser) {
    const user: User = { id: `u${this.users.length + 1}`, role: 'customer', createdAt: new Date(), ...data }
    this.users.push(user)
    return user
  }
}

describe('AuthService', () => {
  it('cadastra cliente sem expor o hash', async () => {
    const service = new AuthService(new FakeUserRepository())
    const user = await service.register({ name: 'Maria', email: 'maria@x.com', password: '12345678' })
    expect(user).toEqual({ id: 'u1', name: 'Maria', email: 'maria@x.com', role: 'customer' })
  })

  it('recusa e-mail repetido', async () => {
    const service = new AuthService(new FakeUserRepository())
    await service.register({ name: 'Maria', email: 'maria@x.com', password: '12345678' })
    await expect(service.register({ name: 'Outra', email: 'maria@x.com', password: '12345678' })).rejects.toMatchObject({
      code: 'email_taken',
    })
  })

  it('faz login com a senha certa e recusa a errada', async () => {
    const service = new AuthService(new FakeUserRepository())
    await service.register({ name: 'Maria', email: 'maria@x.com', password: '12345678' })
    const user = await service.login({ email: 'maria@x.com', password: '12345678' })
    expect(user.email).toBe('maria@x.com')
    await expect(service.login({ email: 'maria@x.com', password: 'errada123' })).rejects.toMatchObject({
      code: 'invalid_credentials',
    })
  })

  it('devolve o perfil e recusa usuário que não existe mais', async () => {
    const service = new AuthService(new FakeUserRepository())
    const user = await service.register({ name: 'Maria', email: 'maria@x.com', password: '12345678' })
    expect(await service.getProfile(user.id)).toEqual(user)
    await expect(service.getProfile('sumiu')).rejects.toMatchObject({ code: 'unauthorized' })
  })

  it('valida o corpo do cadastro', async () => {
    const service = new AuthService(new FakeUserRepository())
    await expect(service.register(undefined)).rejects.toMatchObject({ code: 'validation_error' })
  })
})
