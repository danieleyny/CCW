import { brand } from "@/config/brand"
import { buildMetadata } from "@/lib/seo"
import { Desk } from "@/components/marketing/contact/Desk"

export const metadata = buildMetadata({
  title: "Book a NYC Gun License Consult",
  description:
    "Book a free consultation and we'll map out your NYC gun license application — what you need, what it costs, and how long it realistically takes.",
  path: "/book",
})

export default function Book() {
  return <Desk start="call" contact={{ name: brand.name, phone: brand.contact.phone, email: brand.contact.email }} />
}
