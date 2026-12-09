import type { ComponentPropsWithoutRef } from 'react';
import { useFotoInspeccion } from '../hooks/useFotoInspeccion';

export default function FotoDeApiario({ src, ...rest }: ComponentPropsWithoutRef<'img'>) {
  const url = useFotoInspeccion(src);
  return <img {...rest} src={url} />;
}
