import type { User } from './user'

export interface Reply {
  id: string
  ticketId: string
  authorId: string
  body: string
  createdAt: Date
  author: Pick<User, 'id' | 'name' | 'role'>
}
