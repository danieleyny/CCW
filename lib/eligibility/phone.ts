/** The eligibility check needs a number we can call, checked in the form and again on the server. */
export const PHONE_MESSAGE = "Enter a phone number with at least 10 digits."

export const hasPhoneDigits = (phone: string) => {
  const digits = phone.replace(/\D/g, "").length
  return digits >= 10 && digits <= 15
}
