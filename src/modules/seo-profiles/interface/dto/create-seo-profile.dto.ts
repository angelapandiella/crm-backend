import { IsInt, IsNotEmpty, IsString, IsUUID, Max, Min } from 'class-validator';

export class CreateSeoProfileDto {
  @IsUUID()
  clientId: string;

  @IsString()
  @IsNotEmpty()
  blogContext: string;

  @IsString()
  @IsNotEmpty()
  editorialTone: string;

  @IsInt()
  @Min(1)
  @Max(31)
  articlesPerMonth: number;

  @IsInt()
  @Min(1)
  @Max(31)
  publicationDay: number;

  @IsInt()
  @Min(0)
  @Max(23)
  publicationHour: number;

  @IsInt()
  @Min(0)
  @Max(59)
  publicationMin: number;
}
