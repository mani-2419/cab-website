import { NextRequest, NextResponse } from "next/server"

export async function POST(req: NextRequest) {
  try {
    const { phone, otp } = await req.json()

    if (!phone || !otp) {
      return NextResponse.json({ success: false, message: "Phone and OTP are required" }, { status: 400 })
    }

    const cleanPhone = phone.replace(/\D/g, "").replace(/^91/, "").slice(-10)
    const indianPhone = `91${cleanPhone}`

    const widgetId = process.env.MSG91_WIDGET_ID
    const authKey = process.env.MSG91_AUTH_KEY

    const response = await fetch(
      `https://control.msg91.com/api/v5/widget/verifyOTP?widgetId=${widgetId}&identifier=${indianPhone}&otp=${otp}&authkey=${authKey}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
      }
    )

    const data = await response.json()

    if (data?.type === "success") {
      return NextResponse.json({ success: true, message: "OTP verified successfully" })
    } else {
      return NextResponse.json({ success: false, message: "Invalid OTP. Please try again." }, { status: 400 })
    }
  } catch (error) {
    return NextResponse.json({ success: false, message: "Server error" }, { status: 500 })
  }
}