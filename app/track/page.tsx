"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { useStore } from "@/components/store";

export default function TrackPage() {
  const { orders } = useStore(); const router = useRouter(); const [error,setError] = useState("");
  function search(event:FormEvent<HTMLFormElement>) { event.preventDefault(); const data=new FormData(event.currentTarget); const number=String(data.get("number")).trim().toUpperCase(); const phone=String(data.get("phone")).replace(/\D/g,""); const order=orders.find(item=>item.orderNumber.toUpperCase()===number && item.phone.replace(/\D/g,"").endsWith(phone)); if(order) router.push(`/order/${order.id}`); else setError("We couldn’t find that order. Check the number and phone, then try again."); }
  return <main className="page-shell narrow-page"><div className="page-title"><span className="kicker">ORDER UPDATES</span><h1>Track your order</h1><p>Enter the order number shown after checkout.</p></div><form className="panel track-form" onSubmit={search}><label className="field">Order number<input name="number" required placeholder="CC-12345" /></label><label className="field">Phone number<input name="phone" required placeholder="Last digits are okay" /></label>{error&&<p className="form-error">{error}</p>}<button className="primary-button full-button"><Search size={17}/> Find my order</button></form></main>;
}
