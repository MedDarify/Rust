import { IsNotEmpty, IsPositive, IsString } from 'class-validator';

export class CreateOrderDto {
  @IsString() @IsNotEmpty()
  customer: string;

  @IsString() @IsNotEmpty()
  product: string;

  @IsPositive()
  total: number;
}
