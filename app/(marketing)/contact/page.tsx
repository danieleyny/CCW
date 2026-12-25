import { brand } from "@/config/brand"
import { buildMetadata } from "@/lib/seo"
import { Desk } from "@/components/marketing/contact/Desk"

export const metadata = buildMetadata({
  title: "Contact Us — NYC Gun License Help",
  description:
    "Talk to the Gun License NYC team about your application. Call (929) 352-5961 or email gunlicensenyc@gmail.com — we answer real questions honestly.",
  path: "/contact",
})

export default function Contact() {
  return <Desk start="write" contact={{ name: brand.name, phone: brand.contact.phone, email: brand.contact.email }} />
}
