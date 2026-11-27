import type {MetadataRoute} from "next";

export default function manifest():MetadataRoute.Manifest{
 return {
  name:"LeadSync",
  short_name:"LeadSync",
  description:"Leads, sales, workshop and clinic records in one workspace.",
  start_url:"/",
  scope:"/",
  display:"standalone",
  orientation:"any",
  background_color:"#ffffff",
  theme_color:"#111111",
  icons:[
   {src:"/icon-192.png",sizes:"192x192",type:"image/png",purpose:"any"},
   {src:"/icon-512.png",sizes:"512x512",type:"image/png",purpose:"any"},
   {src:"/icon-maskable-512.png",sizes:"512x512",type:"image/png",purpose:"maskable"},
   {src:"/icon.svg",sizes:"any",type:"image/svg+xml",purpose:"any"},
  ],
 };
}
