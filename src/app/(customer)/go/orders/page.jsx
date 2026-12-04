"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, LoaderCircle } from "lucide-react";
import { goApi } from "@/lib/api/go";

export default function GoOrdersPage() {
  const [orders,setOrders]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState("");
  useEffect(()=>{Promise.all([goApi.shopOrders(),goApi.sendOrders()]).then(([shop,send])=>setOrders([...(shop.orders||[]).map(o=>({...o,goType:"Shop"})),...(send.orders||[]).map(o=>({...o,goType:"Send"}))].sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt)))).catch(e=>setError(e.response?.data?.message||"Unable to load your Go orders.")).finally(()=>setLoading(false))},[]);
  return <main className="min-h-screen bg-[#faf9f6] px-4 py-8 text-[#20241f]"><div className="mx-auto max-w-4xl"><Link href="/go" className="flex items-center gap-2 text-sm font-semibold text-[#68716a]"><ArrowLeft size={16}/> MelaChow Go</Link><h1 className="mt-6 text-3xl font-extrabold">Your Go orders</h1>{error&&<p className="mt-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}{loading?<LoaderCircle className="mt-8 animate-spin text-[#e66d11]"/>:orders.length?<div className="mt-5 space-y-3">{orders.map(o=><Link key={`${o.goType}-${o.id}`} href={`/go/orders/${o.id}?type=${o.goType.toLowerCase()}`} className="flex items-center justify-between rounded-2xl border bg-white p-5"><div><p className="text-xs font-bold uppercase tracking-wider text-[#e66d11]">Go · {o.goType}</p><h2 className="mt-1 font-bold">{o.orderReference||o.id}</h2><p className="mt-1 text-sm text-[#68716a]">{String(o.status||"").replaceAll("_"," ")} · {String(o.paymentStatus||"")}</p></div><ArrowRight size={18}/></Link>)}</div>:<p className="mt-8 rounded-2xl border border-dashed bg-white p-10 text-center text-sm text-[#68716a]">Your Go orders will appear here.</p>}</div></main>
}
