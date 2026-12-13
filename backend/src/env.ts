export interface Env {
  IMAGES: R2Bucket;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  JWT_SECRET: string;
  RAZORPAY_KEY_ID: string;
  RAZORPAY_KEY_SECRET: string;
  /** Set in the Razorpay dashboard when creating the webhook; not the API key. */
  RAZORPAY_WEBHOOK_SECRET: string;
  /** Resend API key. Order emails are simply skipped while this is unset. */
  RESEND_API_KEY: string;
  /** Sender, e.g. 'AL-KAIF <orders@alkaif.in>'. Must be a verified domain. */
  ORDER_FROM_EMAIL: string;
  /** Where the maison's own copy of each order goes. */
  SHOP_EMAIL: string;
  /** Shipmozo keys. Note they are issued in the reverse of the order used. */
  SHIPMOZO_PUBLIC_KEY: string;
  SHIPMOZO_PRIVATE_KEY: string;
  /** Pickup address id from the Shipmozo panel. */
  SHIPMOZO_WAREHOUSE_ID: string;
  /** Pin code parcels are collected from; defaults to the Vapi atelier. */
  SHIPMOZO_PICKUP_PINCODE: string;
  ADMIN_EMAIL: string;
  ADMIN_PASSWORD: string;
  /** Must be presented to run /api/setup/init. Unset means the route is closed. */
  SETUP_SECRET: string;
  /** Review photos. All three are Worker secrets; photos are off while any is unset. */
  CLOUDINARY_CLOUD_NAME: string;
  CLOUDINARY_API_KEY: string;
  CLOUDINARY_API_SECRET: string;
}
