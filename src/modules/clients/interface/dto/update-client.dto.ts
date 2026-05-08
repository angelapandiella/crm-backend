import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
} from 'class-validator';

export class UpdateClientDto {
  @IsString()
  @IsNotEmpty()
  @IsOptional()
  fullName?: string;

  @IsString()
  @IsNotEmpty()
  @IsOptional()
  domain?: string;

  @IsUrl()
  @IsOptional()
  wpUrl?: string;

  @IsString()
  @IsNotEmpty()
  @IsOptional()
  wpUser?: string;

  @IsString()
  @IsNotEmpty()
  @IsOptional()
  wpAppPassword?: string;

  @IsString()
  @IsOptional()
  @Matches(/^[A-Za-z]+\/[A-Za-z_]+$/, { message: 'timezone must be a valid IANA timezone (e.g. Europe/Madrid)' })
  timezone?: string;
}
