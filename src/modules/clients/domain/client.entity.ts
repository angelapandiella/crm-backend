export class ClientEntity {
  id:              string;
  fullName:        string;
  domain:          string;
  wpUrl:           string;
  wpUser:          string;
  wpAppPassword:   string; // always AES-256-GCM encrypted — never expose in responses
  timezone:        string;
  isActive:        boolean;
  createdAt:       Date;
  updatedAt:       Date;
  createdByUserId: string;
}
