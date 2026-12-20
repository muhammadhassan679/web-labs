import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, Matches } from 'class-validator';
import { TrimString } from '../../common/validators/trimmed-string.decorators';

export class RegisterDto {
  @TrimString()
  @IsString()
  @Length(3, 80, {
    message: 'fullName must be between 3 and 80 characters after trimming',
  })
  fullName!: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'email must be a valid email address' })
  email!: string;

  // Do NOT trim or silently alter passwords
  @IsString()
  @Length(8, 72, {
    message: 'password must be between 8 and 72 characters',
  })
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/, {
    message: 'password must contain at least one letter and one digit',
  })
  password!: string;
}
