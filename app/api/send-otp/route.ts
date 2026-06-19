import { NextRequest, NextResponse } from "next/server"

export async function POST(req: NextRequest) {
  try {
    const { phone } = await req.json()

    if (!phone || phone.length < 10) {
      return NextResponse.json({ success: false, message: "Invalid phone number" }, { status: 400 })
    }

    // Clean phone number — remove spaces, dashes, +91 prefix
    const cleanPhone = phone.replace(/\D/g, "").replace(/^91/, "").slice(-10)
    const indianPhone = `91${cleanPhone}`

    const widgetId = process.env.MSG91_WIDGET_ID
    const authKey = process.env.MSG91_AUTH_KEY

    const response = await fetch(
      `https://control.msg91.com/api/v5/widget/sendOTP?widgetId=${widgetId}&identifier=${indianPhone}&authkey=${authKey}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
      }
    )

    const data = await response.json()

console.log("Status:", response.status)
console.log("URL:", response.url)

const text = await response.text()
console.log("RAW RESPONSE:", text)
    if (data?.type === "success") {
      return NextResponse.json({ success: true, message: "OTP sent successfully" })
    } else {
      return NextResponse.json({ success: false, message: data?.message || "Failed to send OTP" }, { status: 500 })
    }
  } catch (error) {
    return NextResponse.json({ success: false, message: "Server error" }, { status: 500 })
  }
}