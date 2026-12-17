import { z } from 'zod';

export const PIN_CODE_REGEX = /^[1-9][0-9]{5}$/;
export const INDIAN_MOBILE_REGEX = /^(?:\+91[\s-]?)?[6-9]\d{9}$/;
export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
export const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export function isValidPinCode(pin) {
  return PIN_CODE_REGEX.test(String(pin || '').trim());
}

export function normalizeIndianMobile(input) {
  const digits = String(input || '').replace(/[\s-]/g, '');
  if (/^\+91[6-9]\d{9}$/.test(digits)) return digits;
  if (/^91[6-9]\d{9}$/.test(digits)) return `+${digits}`;
  if (/^[6-9]\d{9}$/.test(digits)) return `+91${digits}`;
  return null;
}

export const indianAddressSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(100),
  mobile: z
    .string()
    .trim()
    .refine((v) => INDIAN_MOBILE_REGEX.test(v), 'Enter a valid 10-digit Indian mobile number'),
  pinCode: z
    .string()
    .trim()
    .refine((v) => PIN_CODE_REGEX.test(v), 'Enter a valid 6-digit Indian PIN code'),
  line1: z.string().trim().min(5, 'Flat, House no., Building or Apartment is required').max(160),
  line2: z.string().trim().min(3, 'Area, Street, Sector or Village is required').max(160),
  landmark: z.string().trim().max(100).optional().default(''),
  city: z.string().trim().min(2, 'Town/City is required').max(80),
  state: z.string().trim().min(2, 'State is required').max(80),
  addressType: z.enum(['HOME', 'WORK', 'OTHER']).default('HOME'),
  deliveryInstructions: z.string().trim().max(250).optional().default(''),
  isDefault: z.boolean().optional().default(false)
});

export const sellerKycSchema = z.object({
  storeName: z.string().trim().min(3, 'Store display name must be at least 3 characters').max(80),
  legalName: z.string().trim().min(3, 'Registered business legal name is required').max(120),
  ownerName: z.string().trim().min(2, 'Owner full name is required').max(80),
  supportEmail: z.string().trim().email('Valid support email is required'),
  supportPhone: z
    .string()
    .trim()
    .refine((v) => INDIAN_MOBILE_REGEX.test(v), 'Valid 10-digit Indian mobile required'),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => GSTIN_REGEX.test(v), 'Enter a valid 15-character GSTIN (e.g. 27AABCU9603R1ZM)'),
  pan: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => PAN_REGEX.test(v), 'Enter a valid 10-character PAN (e.g. AABCU9603R)'),
  pickupPinCode: z
    .string()
    .trim()
    .refine((v) => PIN_CODE_REGEX.test(v), 'Valid 6-digit pickup PIN code required'),
  pickupAddress: z.string().trim().min(10, 'Complete pickup address required').max(240),
  returnAddress: z.string().trim().min(10, 'Complete return address required').max(240),
  bankAccountName: z.string().trim().min(2, 'Account holder name required').max(100),
  bankAccountNumber: z.string().trim().min(9, 'Valid bank account number required').max(20),
  ifscCode: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => IFSC_REGEX.test(v), 'Enter valid 11-character IFSC code (e.g. HDFC0001234)')
});

export const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
  'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand',
  'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur',
  'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan',
  'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh',
  'Uttarakhand', 'West Bengal', 'Chandigarh', 'Puducherry', 'Jammu and Kashmir'
];
