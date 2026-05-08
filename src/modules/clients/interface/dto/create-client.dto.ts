import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
} from 'class-validator';

export class CreateClientDto {
  @IsString()
  @IsNotEmpty()
  fullName: string;

  @IsString()
  @IsNotEmpty()
  domain: string;

  @IsUrl()
  wpUrl: string;

  @IsString()
  @IsNotEmpty()
  wpUser: string;

  @IsString()
  @IsNotEmpty()
  wpAppPassword: string;

  @IsString()
  @IsOptional()
  // Basic IANA timezone format: Region/City
  @Matches(/^[A-Za-z]+\/[A-Za-z_]+$/, { message: 'timezone must be a valid IANA timezone (e.g. Europe/Madrid)' })
  timezone?: string;
}
