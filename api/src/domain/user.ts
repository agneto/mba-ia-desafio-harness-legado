export type Role = 'customer' | 'agent' | 'admin'

export interface User {
  id: string
  name: string
  email: string
  passwordHash: string
  role: Role
  createdAt: Date
}

export type CurrentUser = Pick<User, 'id' | 'role'>
