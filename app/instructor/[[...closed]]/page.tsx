import {brand} from "@/config/brand"
export const metadata={title:"Instructor portal closed",robots:{index:false,follow:false}}
export default function Closed(){
  return <main className="mx-auto max-w-xl px-6 py-24">
    <h1 className="font-display text-3xl">The instructor portal has closed.</h1>
    <p className="mt-4">Contact us at <a className="underline" href={"mailto:"+brand.supportEmail}>{brand.supportEmail}</a>.</p>
  </main>
}
