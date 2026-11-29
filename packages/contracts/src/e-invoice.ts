export type InvoiceRegistration = {
  irn:string; signedQr:string; acknowledgement:string; acknowledgedAt:string;
  ewayNumber?:string; ewayValidTill?:string; ewayOutstanding?:boolean;
};
export type RegistrationDetails = {
  sellerCity:string; sellerPin:string; buyerCity:string; buyerPin:string;
  road?:{distanceKm:number; vehicle:string};
};
