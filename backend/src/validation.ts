import {z} from 'zod'
import {current,today} from './ledger.ts'
export const email=z.string().trim().toLowerCase().pipe(z.email())
export const password=z.string().min(8).refine(s=>Buffer.byteLength(s)<=72)
export const month=z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/)
export const date=z.iso.date()
export const text=z.string().trim().max(1000)
export const required=text.min(1)
export const money=z.number().int().min(1).max(100000000)
export const id=z.string().min(1).max(130).regex(/^[\p{L}\p{M}\d.'’+-]+$/u)
export const newFamily=z.object({
  head:required.max(100).regex(/^[\p{L}\p{M}\s.'’-]+$/u),
  phone:required.transform(s=>s.replace(/\s/g,'')).pipe(z.string().regex(/^\+?\d{7,15}$/,'Enter a valid phone number'))
})
export const family=z.object({
  head:required,name:text.default(''),consent:z.boolean().default(false),phone:text.default(''),
  address:text.default(''),notes:text.default(''),joined:month.refine(m=>m<=current()),
  inactive:month.optional(),rate:money.optional()
}).refine(f=>!f.inactive||f.inactive>f.joined)
export const payment=z.object({
  family:id,amount:money,date:date.refine(d=>d<=today()),method:z.enum(['Cash','UPI','Bank Transfer','Other']),
  months:z.array(month).max(120),reference:text.optional(),notes:text.optional(),key:z.uuid(),preview:z.string().optional()
})
export const announcement=z.object({
  title:required,description:required,category:required,publish:date,expiry:date.optional(),
  published:z.boolean(),archived:z.boolean().default(false)
}).refine(a=>!a.expiry||a.expiry>=a.publish)
export const settings=z.object({
  name:required,description:text,address:text,contact:text,branding:text,
  image:z.union([z.literal(''),z.url({protocol:/^https$/})]),currency:z.enum(['INR','USD','GBP','EUR']),
  names:z.boolean(),amounts:z.boolean(),enabled:z.boolean(),
  rate:z.object({month:month.refine(m=>m>current()),amount:money}).optional()
})
