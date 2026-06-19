"use client"

import { useMemo, useState, useEffect, useRef } from "react"

type RouteData = {
  distanceKm: number
  durationMin: number
  distanceText: string
  durationText: string
}

type Step = "search" | "select-cab" | "confirm" | "booked"

const CAB_OPTIONS = [
  {
    name: "Swift Dzire",
    type: "Sedan",
    seats: 4,
    basefare: 300,
    perKm: 11,
    perMin: 1.2,
    eta: "3 min",
    image: "🚗",
    features: ["AC", "Music", "GPS"],
  },
  {
    name: "Ertiga",
    type: "SUV",
    seats: 6,
    basefare: 400,
    perKm: 14,
    perMin: 1.6,
    eta: "5 min",
    image: "🚙",
    features: ["AC", "Music", "GPS", "Extra Luggage"],
  },
  {
    name: "Innova Crysta",
    type: "Premium",
    seats: 7,
    basefare: 600,
    perKm: 18,
    perMin: 2.2,
    eta: "8 min",
    image: "🛻",
    features: ["AC", "Music", "GPS", "Extra Luggage", "Premium Interior"],
  },
]

const POPULAR_CITIES = [
  "Patna", "Patna Airport", "Sheohar", "Muzaffarpur",
  "Darbhanga", "Sitamarhi", "Motihari", "Gaya", "Bhagalpur",
  "Hajipur", "Vaishali", "Samastipur", "Begusarai", "Ara",
]

const CITY_COORDS: Record<string, [number, number]> = {
  "Patna": [85.1376, 25.5941],
  "Patna Airport": [85.0880, 25.5913],
  "Sheohar": [85.2990, 26.5189],
  "Muzaffarpur": [85.3910, 26.1209],
  "Darbhanga": [85.8962, 26.1542],
  "Sitamarhi": [85.4864, 26.5918],
  "Motihari": [84.9162, 26.6505],
  "Gaya": [85.0002, 24.7914],
  "Bhagalpur": [86.9842, 25.2425],
  "Hajipur": [85.2097, 25.6868],
  "Vaishali": [85.1985, 25.7044],
  "Samastipur": [85.7783, 25.8647],
  "Begusarai": [86.1272, 25.4182],
  "Ara": [84.6641, 25.5560],
}

function calculatePrice(cab: typeof CAB_OPTIONS[0], distanceKm: number, durationMin: number, isRoundTrip: boolean) {
  const price = cab.basefare + (cab.perKm * distanceKm) + (cab.perMin * durationMin)
  return Math.round(isRoundTrip ? price * 1.85 : price)
}

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = Math.round(minutes % 60)
  if (h === 0) return `${m} mins`
  if (m === 0) return `${h} hr`
  return `${h} hr ${m} mins`
}

async function getRouteFromORS(from: string, to: string): Promise<RouteData | null> {
  const key = process.env.NEXT_PUBLIC_ORS_KEY
  const fromCoords = CITY_COORDS[from]
  const toCoords = CITY_COORDS[to]
  if (!fromCoords || !toCoords) return null
  try {
    const res = await fetch(
      `https://api.openrouteservice.org/v2/directions/driving-car?api_key=${key}&start=${fromCoords[0]},${fromCoords[1]}&end=${toCoords[0]},${toCoords[1]}`
    )
    const data = await res.json()
    const segment = data?.features?.[0]?.properties?.segments?.[0]
    if (!segment) return null
    const distanceKm = segment.distance / 1000
    const durationMin = segment.duration / 60
    return {
      distanceKm,
      durationMin,
      distanceText: `${distanceKm.toFixed(0)} km`,
      durationText: formatDuration(durationMin),
    }
  } catch {
    return null
  }
}

export default function CabWebsite() {
  const phone = process.env.NEXT_PUBLIC_PHONE
  const whatsapp = process.env.NEXT_PUBLIC_WHATSAPP
  const businessName = process.env.NEXT_PUBLIC_BUSINESS_NAME

  const [step, setStep] = useState<Step>("search")
  const [pickup, setPickup] = useState("")
  const [drop, setDrop] = useState("")
  const [tripType, setTripType] = useState<"one-way" | "round-trip">("one-way")
  const [pickupDate, setPickupDate] = useState("")
  const [pickupTime, setPickupTime] = useState("")
  const [returnDate, setReturnDate] = useState("")
  const [passengers, setPassengers] = useState("1")
  const [selectedCabIdx, setSelectedCabIdx] = useState(0)
  const [name, setName] = useState("")
  const [userPhone, setUserPhone] = useState("")

  const [pickupError, setPickupError] = useState("")
  const [dropError, setDropError] = useState("")
  const [dateError, setDateError] = useState("")
  const [timeError, setTimeError] = useState("")

  const [showPickupSuggestions, setShowPickupSuggestions] = useState(false)
  const [showDropSuggestions, setShowDropSuggestions] = useState(false)

  const [routeData, setRouteData] = useState<RouteData | null>(null)
  const [routeLoading, setRouteLoading] = useState(false)
  const [routeError, setRouteError] = useState("")

  // OTP states
  const [otp, setOtp] = useState("")
  const [otpSent, setOtpSent] = useState(false)
  const [otpVerified, setOtpVerified] = useState(false)
  const [otpError, setOtpError] = useState("")
  const [otpLoading, setOtpLoading] = useState(false)
  const [otpVerifyLoading, setOtpVerifyLoading] = useState(false)
  const [resendTimer, setResendTimer] = useState(0)

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Countdown timer for resend OTP
  useEffect(() => {
    if (resendTimer > 0) {
      timerRef.current = setInterval(() => {
        setResendTimer(prev => {
          if (prev <= 1) {
            if (timerRef.current) clearInterval(timerRef.current)
            return 0
          }
          return prev - 1
        })
      }, 1000)
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [resendTimer])

  useEffect(() => {
    if (pickup === drop && pickup !== "") { setRouteData(null); setRouteError(""); return }
    if (CITY_COORDS[pickup] && CITY_COORDS[drop]) {
      setRouteLoading(true); setRouteError(""); setRouteData(null)
      if (debounceRef.current) clearTimeout(debounceRef.current)
      debounceRef.current = setTimeout(async () => {
        const data = await getRouteFromORS(pickup, drop)
        if (data) { setRouteData(data); setRouteError("") }
        else setRouteError("Could not fetch route. Please try again.")
        setRouteLoading(false)
      }, 800)
    } else { setRouteData(null); setRouteLoading(false) }
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [pickup, drop])

  const prices = useMemo(() => {
    if (!routeData) return null
    return CAB_OPTIONS.map(cab => calculatePrice(cab, routeData.distanceKm, routeData.durationMin, tripType === "round-trip"))
  }, [routeData, tripType])

  const finalPrice = prices ? prices[selectedCabIdx] : null

  const pickupSuggestions = POPULAR_CITIES.filter(c => c.toLowerCase().includes(pickup.toLowerCase()) && pickup.length > 0 && c !== pickup)
  const dropSuggestions = POPULAR_CITIES.filter(c => c.toLowerCase().includes(drop.toLowerCase()) && drop.length > 0 && c !== drop)
  const today = new Date().toISOString().split("T")[0]

  const handleSearch = () => {
    let hasError = false
    if (!pickup.trim()) { setPickupError("Please enter pickup location"); hasError = true } else setPickupError("")
    if (!drop.trim()) { setDropError("Please enter drop location"); hasError = true } else setDropError("")
    if (pickup.trim().toLowerCase() === drop.trim().toLowerCase()) { setDropError("Pickup and drop cannot be same"); hasError = true }
    if (!pickupDate) { setDateError("Please select pickup date"); hasError = true } else setDateError("")
    if (!pickupTime) { setTimeError("Please select pickup time"); hasError = true } else setTimeError("")
    if (tripType === "round-trip" && !returnDate) { alert("Please select return date"); hasError = true }
    if (hasError) return
    setStep("select-cab")
    setTimeout(() => document.getElementById("cab-selection")?.scrollIntoView({ behavior: "smooth" }), 100)
  }

  const handleBook = () => {
    setStep("confirm")
    setTimeout(() => document.getElementById("confirm-section")?.scrollIntoView({ behavior: "smooth" }), 100)
  }

  // Real OTP Send via MSG91
  const handleSendOtp = async () => {
    if (!userPhone || userPhone.replace(/\D/g, "").length < 10) {
      setOtpError("Please enter a valid 10-digit phone number")
      return
    }
    setOtpLoading(true)
    setOtpError("")
    try {
      const res = await fetch("/api/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: userPhone }),
      })
      const data = await res.json()
      if (data.success) {
        setOtpSent(true)
        setResendTimer(30) // 30 second cooldown before resend
        setOtpError("")
      } else {
        setOtpError(data.message || "Failed to send OTP. Please try again.")
      }
    } catch {
      setOtpError("Network error. Please try again.")
    }
    setOtpLoading(false)
  }

  // Real OTP Verify via MSG91
  const handleVerifyOtp = async () => {
    if (!otp || otp.length < 4) {
      setOtpError("Please enter the 4-digit OTP")
      return
    }
    setOtpVerifyLoading(true)
    setOtpError("")
    try {
      const res = await fetch("/api/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: userPhone, otp }),
      })
      const data = await res.json()
      if (data.success) {
        setOtpVerified(true)
        setOtpError("")
      } else {
        setOtpVerified(false)
        setOtpError(data.message || "Invalid OTP. Please try again.")
      }
    } catch {
      setOtpError("Network error. Please try again.")
    }
    setOtpVerifyLoading(false)
  }

  const whatsappMessage = encodeURIComponent(
    `Hello ${businessName}! 🚕\n\nBooking Details:\n` +
    `• Name: ${name}\n• Phone: ${userPhone}\n• From: ${pickup}\n• To: ${drop}\n` +
    `• Trip Type: ${tripType === "one-way" ? "One Way" : "Round Trip"}\n` +
    `• Cab: ${CAB_OPTIONS[selectedCabIdx].name} (${CAB_OPTIONS[selectedCabIdx].type})\n` +
    `• Passengers: ${passengers}\n• Date: ${pickupDate}\n• Time: ${pickupTime}\n` +
    (tripType === "round-trip" ? `• Return Date: ${returnDate}\n` : "") +
    `• Distance: ${routeData?.distanceText || "N/A"}\n` +
    `• Duration: ${routeData?.durationText || "N/A"}\n` +
    `• Fare: ₹${finalPrice?.toLocaleString()}\n\nPlease confirm my booking.`
  )

  const handleConfirm = () => {
    setStep("booked")
    window.open(`https://wa.me/${whatsapp}?text=${whatsappMessage}`, "_blank")
    setTimeout(() => document.getElementById("booked-section")?.scrollIntoView({ behavior: "smooth" }), 100)
  }

  const resetBooking = () => {
    setStep("search"); setPickup(""); setDrop(""); setName(""); setUserPhone("")
    setRouteData(null); setOtpSent(false); setOtpVerified(false); setOtp("")
    setOtpError(""); setResendTimer(0)
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  return (
    <div className="min-h-screen font-sans" style={{ background: "#f8f7f4" }}>

      {/* NAV */}
      <nav style={{ background: "#0f1923", borderBottom: "1px solid #1e2d3d" }} className="sticky top-0 z-50 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div style={{ background: "#f5c518", width: 36, height: 36, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <span style={{ fontSize: 20 }}>🚕</span>
            </div>
            <div>
              <div style={{ color: "#fff", fontWeight: 700, fontSize: 18, letterSpacing: "-0.3px" }}>{businessName}</div>
              <div style={{ color: "#f5c518", fontSize: 11, fontWeight: 500 }}>Bihar's Trusted Cab Service</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <a href={`tel:+${phone}`} style={{ background: "#f5c518", color: "#0f1923", padding: "8px 18px", borderRadius: 10, fontWeight: 700, fontSize: 14, textDecoration: "none", display: "flex", alignItems: "center", gap: 6 }}>
              📞 Call Now
            </a>
            <a href={`https://wa.me/${whatsapp}`} target="_blank" style={{ background: "#25d366", color: "#fff", padding: "8px 18px", borderRadius: 10, fontWeight: 700, fontSize: 14, textDecoration: "none" }}>
              WhatsApp
            </a>
          </div>
        </div>
      </nav>

      {/* HERO + BOOKING FORM */}
      <section style={{ background: "linear-gradient(135deg, #0f1923 0%, #1a2d40 60%, #0f1923 100%)", paddingTop: 60, paddingBottom: 80 }} className="px-6">
        <div className="max-w-6xl mx-auto grid md:grid-cols-2 gap-12 items-center">
          <div>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "rgba(245,197,24,0.15)", border: "1px solid rgba(245,197,24,0.3)", borderRadius: 30, padding: "6px 16px", marginBottom: 24 }}>
              <span style={{ color: "#f5c518", fontSize: 12, fontWeight: 600, letterSpacing: "0.5px", textTransform: "uppercase" }}>⭐ Bihar's #1 Cab Service</span>
            </div>
            <h1 style={{ color: "#fff", fontSize: 46, fontWeight: 800, lineHeight: 1.1, marginBottom: 20, letterSpacing: "-1px" }}>
              Book Your Cab<br />
              <span style={{ color: "#f5c518" }}>Instantly.</span> Travel<br />
              with Confidence.
            </h1>
            <p style={{ color: "#8fa3b8", fontSize: 17, lineHeight: 1.7, marginBottom: 32 }}>
              24×7 outstation taxi service across Bihar. One-way, round trip and airport pickups with professional drivers and instant WhatsApp confirmation.
            </p>
            <div className="flex flex-wrap gap-4 mb-8">
              {["✅ No Hidden Charges", "✅ Professional Drivers", "✅ AC Cabs", "✅ Instant Confirmation"].map(f => (
                <span key={f} style={{ color: "#8fa3b8", fontSize: 14 }}>{f}</span>
              ))}
            </div>
          </div>

          {/* BOOKING CARD */}
          <div style={{ background: "#fff", borderRadius: 24, padding: 32, boxShadow: "0 25px 60px rgba(0,0,0,0.3)" }}>
            <h2 style={{ fontSize: 22, fontWeight: 800, marginBottom: 6, color: "#0f1923" }}>Book a Cab</h2>
            <p style={{ color: "#888", fontSize: 14, marginBottom: 24 }}>Get instant fare & WhatsApp confirmation</p>

            <div style={{ display: "flex", background: "#f0f0f0", borderRadius: 12, padding: 4, marginBottom: 20 }}>
              {(["one-way", "round-trip"] as const).map((t) => (
                <button key={t} onClick={() => setTripType(t)} style={{ flex: 1, padding: "10px", borderRadius: 10, border: "none", fontWeight: 600, fontSize: 14, cursor: "pointer", transition: "all 0.2s", background: tripType === t ? "#0f1923" : "transparent", color: tripType === t ? "#f5c518" : "#666" }}>
                  {t === "one-way" ? "One Way" : "Round Trip"}
                </button>
              ))}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {/* Pickup */}
              <div style={{ position: "relative" }}>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#555", display: "block", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.5px" }}>Pickup Location</label>
                <input type="text" placeholder="e.g. Patna" value={pickup}
                  onChange={(e) => { setPickup(e.target.value); setShowPickupSuggestions(true); setStep("search"); setRouteData(null) }}
                  onBlur={() => setTimeout(() => setShowPickupSuggestions(false), 150)}
                  style={{ width: "100%", border: pickupError ? "2px solid #e53e3e" : "2px solid #e8e8e8", borderRadius: 12, padding: "12px 16px", fontSize: 15, outline: "none", boxSizing: "border-box" }} />
                {pickupError && <p style={{ color: "#e53e3e", fontSize: 12, marginTop: 4 }}>{pickupError}</p>}
                {showPickupSuggestions && pickupSuggestions.length > 0 && (
                  <div style={{ position: "absolute", top: "100%", left: 0, right: 0, background: "#fff", border: "1px solid #e8e8e8", borderRadius: 12, zIndex: 100, boxShadow: "0 8px 24px rgba(0,0,0,0.1)", overflow: "hidden" }}>
                    {pickupSuggestions.map(c => (
                      <div key={c} onClick={() => { setPickup(c); setShowPickupSuggestions(false); setPickupError("") }} style={{ padding: "12px 16px", cursor: "pointer", fontSize: 14, borderBottom: "1px solid #f0f0f0" }} onMouseEnter={e => (e.currentTarget.style.background = "#f8f8f8")} onMouseLeave={e => (e.currentTarget.style.background = "#fff")}>
                        📍 {c}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Drop */}
              <div style={{ position: "relative" }}>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#555", display: "block", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.5px" }}>Drop Location</label>
                <input type="text" placeholder="e.g. Sheohar" value={drop}
                  onChange={(e) => { setDrop(e.target.value); setShowDropSuggestions(true); setStep("search"); setRouteData(null) }}
                  onBlur={() => setTimeout(() => setShowDropSuggestions(false), 150)}
                  style={{ width: "100%", border: dropError ? "2px solid #e53e3e" : "2px solid #e8e8e8", borderRadius: 12, padding: "12px 16px", fontSize: 15, outline: "none", boxSizing: "border-box" }} />
                {dropError && <p style={{ color: "#e53e3e", fontSize: 12, marginTop: 4 }}>{dropError}</p>}
                {showDropSuggestions && dropSuggestions.length > 0 && (
                  <div style={{ position: "absolute", top: "100%", left: 0, right: 0, background: "#fff", border: "1px solid #e8e8e8", borderRadius: 12, zIndex: 100, boxShadow: "0 8px 24px rgba(0,0,0,0.1)", overflow: "hidden" }}>
                    {dropSuggestions.map(c => (
                      <div key={c} onClick={() => { setDrop(c); setShowDropSuggestions(false); setDropError("") }} style={{ padding: "12px 16px", cursor: "pointer", fontSize: 14, borderBottom: "1px solid #f0f0f0" }} onMouseEnter={e => (e.currentTarget.style.background = "#f8f8f8")} onMouseLeave={e => (e.currentTarget.style.background = "#fff")}>
                        🏁 {c}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {routeLoading && (
                <div style={{ background: "#fffbeb", border: "1px solid #f5c518", borderRadius: 12, padding: "12px 16px", fontSize: 13, color: "#92400e" }}>
                  ⏳ Calculating real distance & fare...
                </div>
              )}
              {routeData && !routeLoading && (
                <div style={{ background: "#f0fdf4", border: "1px solid #86efac", borderRadius: 12, padding: "12px 16px", fontSize: 13, color: "#166534" }}>
                  ✅ <strong>{routeData.distanceText}</strong> · <strong>{routeData.durationText}</strong> · Fares calculated below
                </div>
              )}
              {routeError && (
                <div style={{ background: "#fff7ed", border: "1px solid #fed7aa", borderRadius: 12, padding: "12px 16px", fontSize: 13, color: "#9a3412" }}>⚠️ {routeError}</div>
              )}
              {!CITY_COORDS[pickup] && pickup.length > 2 && (
                <div style={{ background: "#fff7ed", border: "1px solid #fed7aa", borderRadius: 12, padding: "12px 16px", fontSize: 13, color: "#9a3412" }}>
                  📞 City not listed? Call us — we cover all of Bihar!
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "#555", display: "block", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.5px" }}>Date</label>
                  <input type="date" value={pickupDate} min={today} onChange={(e) => { setPickupDate(e.target.value); setDateError("") }} style={{ width: "100%", border: dateError ? "2px solid #e53e3e" : "2px solid #e8e8e8", borderRadius: 12, padding: "12px 16px", fontSize: 14, outline: "none", boxSizing: "border-box" }} />
                  {dateError && <p style={{ color: "#e53e3e", fontSize: 12, marginTop: 4 }}>{dateError}</p>}
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "#555", display: "block", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.5px" }}>Time</label>
                  <input type="time" value={pickupTime} onChange={(e) => { setPickupTime(e.target.value); setTimeError("") }} style={{ width: "100%", border: timeError ? "2px solid #e53e3e" : "2px solid #e8e8e8", borderRadius: 12, padding: "12px 16px", fontSize: 14, outline: "none", boxSizing: "border-box" }} />
                  {timeError && <p style={{ color: "#e53e3e", fontSize: 12, marginTop: 4 }}>{timeError}</p>}
                </div>
              </div>

              {tripType === "round-trip" && (
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "#555", display: "block", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.5px" }}>Return Date</label>
                  <input type="date" value={returnDate} min={pickupDate || today} onChange={(e) => setReturnDate(e.target.value)} style={{ width: "100%", border: "2px solid #e8e8e8", borderRadius: 12, padding: "12px 16px", fontSize: 14, outline: "none", boxSizing: "border-box" }} />
                </div>
              )}

              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#555", display: "block", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.5px" }}>Passengers</label>
                <select value={passengers} onChange={(e) => setPassengers(e.target.value)} style={{ width: "100%", border: "2px solid #e8e8e8", borderRadius: 12, padding: "12px 16px", fontSize: 14, outline: "none", boxSizing: "border-box", background: "#fff" }}>
                  {[1,2,3,4,5,6,7].map(n => <option key={n} value={n}>{n} Passenger{n > 1 ? "s" : ""}</option>)}
                </select>
              </div>

              <button onClick={handleSearch} style={{ width: "100%", background: "#f5c518", color: "#0f1923", border: "none", borderRadius: 14, padding: "16px", fontSize: 16, fontWeight: 800, cursor: "pointer", letterSpacing: "-0.3px" }}>
                Search Cabs →
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* STEP 2: CAB SELECTION */}
      {step !== "search" && routeData && (
        <section id="cab-selection" style={{ padding: "60px 24px", background: "#fff" }}>
          <div className="max-w-6xl mx-auto">
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
              <div style={{ background: "#f5c518", color: "#0f1923", width: 32, height: 32, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800 }}>2</div>
              <h2 style={{ fontSize: 28, fontWeight: 800, color: "#0f1923" }}>Choose Your Cab</h2>
            </div>
            <p style={{ color: "#888", marginBottom: 32, fontSize: 15 }}>{pickup} → {drop} · {routeData.distanceText} · {routeData.durationText}</p>

            <div className="grid md:grid-cols-3 gap-6 mb-8">
              {CAB_OPTIONS.map((cab, idx) => {
                const price = prices![idx]
                const isSelected = selectedCabIdx === idx
                return (
                  <div key={idx} onClick={() => setSelectedCabIdx(idx)} style={{ border: isSelected ? "2px solid #f5c518" : "2px solid #e8e8e8", borderRadius: 20, padding: 24, cursor: "pointer", transition: "all 0.2s", background: isSelected ? "#fffbeb" : "#fff", position: "relative" }}>
                    {isSelected && <div style={{ position: "absolute", top: 14, right: 14, background: "#f5c518", color: "#0f1923", borderRadius: 20, padding: "2px 10px", fontSize: 11, fontWeight: 700 }}>SELECTED</div>}
                    {idx === 1 && !isSelected && <div style={{ position: "absolute", top: 14, right: 14, background: "#0f1923", color: "#f5c518", borderRadius: 20, padding: "2px 10px", fontSize: 11, fontWeight: 700 }}>POPULAR</div>}
                    <div style={{ fontSize: 48, marginBottom: 12 }}>{cab.image}</div>
                    <h3 style={{ fontSize: 20, fontWeight: 800, color: "#0f1923", marginBottom: 4 }}>{cab.name}</h3>
                    <p style={{ color: "#888", fontSize: 13, marginBottom: 4 }}>{cab.type} · {cab.seats} Seats · ETA {cab.eta}</p>
                    <p style={{ color: "#555", fontSize: 12, marginBottom: 12, background: "#f8f8f8", borderRadius: 8, padding: "4px 8px", display: "inline-block" }}>
                      📍 {routeData.distanceText} · ⏱ {routeData.durationText}
                    </p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 16 }}>
                      {cab.features.map(f => <span key={f} style={{ background: "#f0f0f0", color: "#555", borderRadius: 6, padding: "3px 8px", fontSize: 11, fontWeight: 600 }}>{f}</span>)}
                    </div>
                    <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
                      <span style={{ fontSize: 28, fontWeight: 800, color: "#0f1923" }}>₹{price.toLocaleString()}</span>
                      <span style={{ fontSize: 13, color: "#888" }}>{tripType === "round-trip" ? "round trip" : "one way"}</span>
                    </div>
                    <p style={{ fontSize: 11, color: "#aaa", marginTop: 4 }}>₹{cab.perKm}/km + ₹{cab.basefare} base fare</p>
                  </div>
                )
              })}
            </div>

            <div style={{ textAlign: "center" }}>
              <button onClick={handleBook} style={{ background: "#0f1923", color: "#f5c518", border: "none", borderRadius: 14, padding: "16px 48px", fontSize: 16, fontWeight: 800, cursor: "pointer" }}>
                Continue with {CAB_OPTIONS[selectedCabIdx].name} →
              </button>
            </div>
          </div>
        </section>
      )}

      {/* STEP 3: CONFIRM BOOKING */}
      {(step === "confirm" || step === "booked") && (
        <section id="confirm-section" style={{ padding: "60px 24px", background: "#f8f7f4" }}>
          <div className="max-w-2xl mx-auto">
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
              <div style={{ background: "#f5c518", color: "#0f1923", width: 32, height: 32, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800 }}>3</div>
              <h2 style={{ fontSize: 28, fontWeight: 800, color: "#0f1923" }}>Confirm Booking</h2>
            </div>
            <p style={{ color: "#888", marginBottom: 32, fontSize: 15 }}>Verify your phone number to complete booking</p>

            {/* Summary Card */}
            <div style={{ background: "#0f1923", borderRadius: 20, padding: 24, marginBottom: 24, color: "#fff" }}>
              <h3 style={{ color: "#f5c518", fontWeight: 700, marginBottom: 16, fontSize: 16 }}>📋 Booking Summary</h3>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, fontSize: 14 }}>
                {[
                  ["From", pickup], ["To", drop],
                  ["Distance", routeData?.distanceText || "—"], ["Duration", routeData?.durationText || "—"],
                  ["Date", pickupDate || "—"], ["Time", pickupTime || "—"],
                  ["Cab", CAB_OPTIONS[selectedCabIdx].name], ["Passengers", passengers],
                  ["Trip", tripType === "one-way" ? "One Way" : "Round Trip"], ["Fare", `₹${finalPrice?.toLocaleString()}`],
                ].map(([k, v]) => (
                  <div key={k}>
                    <div style={{ color: "#8fa3b8", fontSize: 11, marginBottom: 2, textTransform: "uppercase", letterSpacing: "0.5px" }}>{k}</div>
                    <div style={{ fontWeight: 600, color: k === "Fare" ? "#f5c518" : "#fff" }}>{v}</div>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#555", display: "block", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.5px" }}>Your Name *</label>
                <input type="text" placeholder="Enter your full name" value={name} onChange={(e) => setName(e.target.value)} style={{ width: "100%", border: "2px solid #e8e8e8", borderRadius: 12, padding: "12px 16px", fontSize: 15, outline: "none", boxSizing: "border-box" }} />
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#555", display: "block", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.5px" }}>Your Phone Number *</label>
                <div style={{ display: "flex", gap: 8 }}>
                  <div style={{ background: "#f0f0f0", border: "2px solid #e8e8e8", borderRadius: 12, padding: "12px 16px", fontSize: 15, fontWeight: 600, color: "#555", whiteSpace: "nowrap" }}>🇮🇳 +91</div>
                  <input
                    type="tel"
                    placeholder="10-digit mobile number"
                    value={userPhone}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, "").slice(0, 10)
                      setUserPhone(val)
                      setOtpSent(false)
                      setOtpVerified(false)
                      setOtp("")
                      setOtpError("")
                    }}
                    maxLength={10}
                    style={{ flex: 1, border: "2px solid #e8e8e8", borderRadius: 12, padding: "12px 16px", fontSize: 15, outline: "none", boxSizing: "border-box" }}
                  />
                </div>
              </div>

              {/* OTP Section */}
              {!otpVerified ? (
                <div style={{ background: "#f8f8f8", border: "1px solid #e8e8e8", borderRadius: 16, padding: 20 }}>
                  <p style={{ fontSize: 13, color: "#555", marginBottom: 14, fontWeight: 600 }}>📱 Phone Verification</p>

                  {!otpSent ? (
                    <button
                      onClick={handleSendOtp}
                      disabled={otpLoading || userPhone.length < 10}
                      style={{
                        width: "100%", border: "none", borderRadius: 12, padding: "14px",
                        fontWeight: 700, fontSize: 15, cursor: userPhone.length < 10 ? "not-allowed" : "pointer",
                        background: userPhone.length < 10 ? "#ccc" : "#0f1923",
                        color: userPhone.length < 10 ? "#888" : "#f5c518",
                        transition: "all 0.2s"
                      }}
                    >
                      {otpLoading ? "⏳ Sending OTP..." : "📨 Send OTP to +91" + userPhone}
                    </button>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      <p style={{ fontSize: 12, color: "#166534", background: "#f0fdf4", borderRadius: 8, padding: "8px 12px" }}>
                        ✅ OTP sent to +91{userPhone}
                      </p>
                      <input
                        type="text"
                        placeholder="Enter 4-digit OTP"
                        value={otp}
                        onChange={(e) => { setOtp(e.target.value.replace(/\D/g, "").slice(0, 4)); setOtpError("") }}
                        maxLength={4}
                        style={{ width: "100%", border: "2px solid #e8e8e8", borderRadius: 12, padding: "12px 16px", fontSize: 18, outline: "none", boxSizing: "border-box", textAlign: "center", letterSpacing: 8, fontWeight: 700 }}
                      />
                      <button
                        onClick={handleVerifyOtp}
                        disabled={otpVerifyLoading || otp.length < 4}
                        style={{
                          width: "100%", border: "none", borderRadius: 12, padding: "14px",
                          fontWeight: 700, fontSize: 15, cursor: otp.length < 4 ? "not-allowed" : "pointer",
                          background: otp.length < 4 ? "#ccc" : "#f5c518",
                          color: otp.length < 4 ? "#888" : "#0f1923"
                        }}
                      >
                        {otpVerifyLoading ? "⏳ Verifying..." : "✓ Verify OTP"}
                      </button>
                      <div style={{ display: "flex", justifyContent: "center" }}>
                        {resendTimer > 0 ? (
                          <p style={{ fontSize: 12, color: "#888" }}>Resend OTP in {resendTimer}s</p>
                        ) : (
                          <button onClick={handleSendOtp} disabled={otpLoading} style={{ background: "none", border: "none", color: "#0f1923", fontSize: 13, fontWeight: 600, cursor: "pointer", textDecoration: "underline" }}>
                            {otpLoading ? "Sending..." : "Resend OTP"}
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {otpError && (
                    <p style={{ color: "#e53e3e", fontSize: 12, marginTop: 8, textAlign: "center" }}>⚠️ {otpError}</p>
                  )}
                </div>
              ) : (
                <div style={{ background: "#f0fdf4", border: "1px solid #86efac", borderRadius: 16, padding: 16, display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: 24 }}>✅</span>
                  <div>
                    <p style={{ color: "#166534", fontWeight: 700, fontSize: 14 }}>Phone Verified!</p>
                    <p style={{ color: "#166534", fontSize: 12 }}>+91{userPhone} verified successfully</p>
                  </div>
                </div>
              )}

              <button
                onClick={handleConfirm}
                disabled={!name || userPhone.length < 10 || !otpVerified}
                style={{
                  width: "100%", border: "none", borderRadius: 14, padding: "16px", fontSize: 16, fontWeight: 800,
                  background: !name || userPhone.length < 10 || !otpVerified ? "#ccc" : "#25d366",
                  color: "#fff", cursor: !name || userPhone.length < 10 || !otpVerified ? "not-allowed" : "pointer"
                }}
              >
                📲 Confirm on WhatsApp
              </button>
              <a href={`tel:+${phone}`} style={{ display: "block", textAlign: "center", background: "#0f1923", color: "#f5c518", borderRadius: 14, padding: "14px", fontSize: 15, fontWeight: 700, textDecoration: "none" }}>
                📞 Or Call to Book
              </a>
            </div>
          </div>
        </section>
      )}

      {/* STEP 4: BOOKED */}
      {step === "booked" && (
        <section id="booked-section" style={{ padding: "60px 24px", background: "#f0fdf4", textAlign: "center" }}>
          <div className="max-w-lg mx-auto">
            <div style={{ fontSize: 64, marginBottom: 16 }}>🎉</div>
            <h2 style={{ fontSize: 32, fontWeight: 800, color: "#166534", marginBottom: 12 }}>Booking Sent!</h2>
            <p style={{ color: "#166534", fontSize: 16, marginBottom: 24 }}>Your booking details have been sent to WhatsApp. Our team will confirm within a few minutes.</p>
            <div style={{ background: "#fff", borderRadius: 16, padding: 20, marginBottom: 24, border: "1px solid #86efac" }}>
              <p style={{ color: "#555", fontSize: 14 }}>📞 You can also call us directly at <strong>+{phone}</strong> for instant confirmation.</p>
            </div>
            <button onClick={resetBooking} style={{ background: "#0f1923", color: "#f5c518", border: "none", borderRadius: 14, padding: "14px 32px", fontSize: 15, fontWeight: 700, cursor: "pointer" }}>
              ← Book Another Cab
            </button>
          </div>
        </section>
      )}

      {/* POPULAR ROUTES */}
      <section style={{ padding: "60px 24px", background: step !== "search" ? "#f8f7f4" : "#fff" }}>
        <div className="max-w-6xl mx-auto">
          <h2 style={{ fontSize: 32, fontWeight: 800, marginBottom: 8, color: "#0f1923" }}>Popular Routes</h2>
          <p style={{ color: "#888", marginBottom: 36, fontSize: 15 }}>Click a route to auto-fill your booking</p>
          <div className="grid md:grid-cols-3 gap-5">
            {[
              { from: "Patna", to: "Sheohar" }, { from: "Patna Airport", to: "Sheohar" },
              { from: "Patna", to: "Muzaffarpur" }, { from: "Patna", to: "Darbhanga" },
              { from: "Patna", to: "Sitamarhi" }, { from: "Patna", to: "Motihari" },
              { from: "Patna", to: "Gaya" }, { from: "Patna", to: "Bhagalpur" },
              { from: "Muzaffarpur", to: "Darbhanga" },
            ].map((route, i) => (
              <div key={i} onClick={() => { setPickup(route.from); setDrop(route.to); setStep("search"); window.scrollTo({ top: 0, behavior: "smooth" }) }}
                style={{ background: "#fff", border: "2px solid #e8e8e8", borderRadius: 20, padding: 24, cursor: "pointer", transition: "all 0.2s" }}
                onMouseEnter={e => { e.currentTarget.style.border = "2px solid #f5c518"; e.currentTarget.style.boxShadow = "0 8px 24px rgba(0,0,0,0.08)" }}
                onMouseLeave={e => { e.currentTarget.style.border = "2px solid #e8e8e8"; e.currentTarget.style.boxShadow = "none" }}>
                <h3 style={{ fontWeight: 800, fontSize: 16, color: "#0f1923", marginBottom: 8 }}>{route.from} → {route.to}</h3>
                <p style={{ color: "#888", fontSize: 13 }}>Click to search & get live fare</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* WHY CHOOSE US */}
      <section style={{ padding: "60px 24px", background: "#0f1923" }}>
        <div className="max-w-6xl mx-auto text-center">
          <h2 style={{ fontSize: 32, fontWeight: 800, color: "#fff", marginBottom: 8 }}>Why Choose Us?</h2>
          <p style={{ color: "#8fa3b8", marginBottom: 40 }}>Bihar's most trusted outstation cab service</p>
          <div className="grid md:grid-cols-4 gap-6">
            {[["🕐","24×7 Service","Book anytime, we're always available"],["👨‍✈️","Pro Drivers","Verified, trained, and courteous"],["💰","Fair Pricing","No surge, no hidden charges"],["🔒","Safe Journey","GPS tracked, insured rides"]].map(([icon,title,desc]) => (
              <div key={title as string} style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 20, padding: 24 }}>
                <div style={{ fontSize: 36, marginBottom: 12 }}>{icon}</div>
                <h3 style={{ color: "#f5c518", fontWeight: 700, fontSize: 16, marginBottom: 8 }}>{title as string}</h3>
                <p style={{ color: "#8fa3b8", fontSize: 13, lineHeight: 1.6 }}>{desc as string}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer style={{ background: "#0f1923", padding: "40px 24px" }}>
        <div className="max-w-6xl mx-auto grid md:grid-cols-3 gap-8">
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
              <div style={{ background: "#f5c518", width: 32, height: 32, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>🚕</div>
              <span style={{ color: "#fff", fontWeight: 700, fontSize: 16 }}>{businessName}</span>
            </div>
            <p style={{ color: "#8fa3b8", fontSize: 13, lineHeight: 1.7 }}>Bihar's trusted taxi service with professional drivers and affordable prices.</p>
          </div>
          <div>
            <h3 style={{ color: "#f5c518", fontWeight: 700, marginBottom: 16, fontSize: 15 }}>Contact Us</h3>
            <p style={{ color: "#8fa3b8", fontSize: 14, marginBottom: 8 }}>📞 +{phone}</p>
            <p style={{ color: "#8fa3b8", fontSize: 14, marginBottom: 8 }}>💬 WhatsApp: +{whatsapp}</p>
            <p style={{ color: "#8fa3b8", fontSize: 14 }}>🕐 Available 24×7</p>
          </div>
          <div>
            <h3 style={{ color: "#f5c518", fontWeight: 700, marginBottom: 16, fontSize: 15 }}>Service Areas</h3>
            <p style={{ color: "#8fa3b8", fontSize: 13, lineHeight: 1.8 }}>Patna · Sheohar · Muzaffarpur · Sitamarhi · Darbhanga · Motihari · Gaya · Bhagalpur · and all cities in Bihar</p>
          </div>
        </div>
        <div style={{ borderTop: "1px solid rgba(255,255,255,0.08)", marginTop: 32, paddingTop: 20, textAlign: "center" }}>
          <p style={{ color: "#8fa3b8", fontSize: 12 }}>© 2025 {businessName}. All rights reserved.</p>
        </div>
      </footer>
    </div>
  )
}