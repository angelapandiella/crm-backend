export enum UserRole {
  ADMIN  = 'ADMIN',
  EDITOR = 'EDITOR',
}

export class UserEntity {
  id:               string;
  email:            string;
  passwordHash:     string;
  fullName:         string;
  role:             UserRole;
  isActive:         boolean;
  lastLogin:        Date | null;
  refreshTokenHash: string | null;
  createdAt:        Date;
}
