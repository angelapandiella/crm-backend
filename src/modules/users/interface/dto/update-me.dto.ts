import { IsEmail, IsNotEmpty, IsOptional, IsString } from "class-validator";

// Self-edit: nunca permite cambiar el role.
export class UpdateMeDto {
    @IsEmail()
    @IsOptional()
    email?: string;

    @IsString()
    @IsNotEmpty()
    @IsOptional()
    fullName?: string;
}
