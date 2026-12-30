import React, {useState} from "react"
import {createRoot} from "react-dom/client"
import "./App.css"
function Orchard(){
 const [booked,setBooked]=useState(location.hash==="#booked")
 return (<main data-ui-state={booked?"booked":"choose"}>
<img className="art" src="./art.svg" alt="" />
<div className="brand">山丘果集</div><div className="batch">BASKET　/　03</div>
<div className="eyebrow">周日限定 · 产地直达</div>
<h1 data-ui-id="title" data-ui-name="活动标题">初冬蜜橘小箱</h1>
<div className="copy">{booked?"已经为你留好一箱，周日见。":"薄皮多汁，来自山坡上的小果园。"}</div>
<section><b>¥ 39</b><small>每箱 2.5 kg</small><span>周日 10:00 自取</span>
<button className="reserve" data-ui-id="reserve" data-ui-name="预约按钮" type="button" style={{ borderRadius: /* tune:radius */ 6 }} onClick={()=>setBooked(!booked)}>{booked?"取消预约":"预约这一箱"}</button></section></main>)
}
createRoot(document.getElementById("app")).render(<Orchard />)
