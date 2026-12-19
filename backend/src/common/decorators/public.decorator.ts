import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'siraj_is_public';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
