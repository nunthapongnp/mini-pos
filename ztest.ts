import * as z from 'zod';
const s1 = z.number({ invalid_type_error: 'x', required_error: 'y' });
const s2 = z.coerce.number({ invalid_type_error: 'x' });
type In2 = z.input<typeof s2>;
type Out2 = z.output<typeof s2>;
type In1 = z.input<typeof s1>;
type Out1 = z.output<typeof s1>;
