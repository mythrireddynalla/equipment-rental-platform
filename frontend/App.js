import React, { useEffect, useState } from "react";
import { SafeAreaView, ScrollView, View, Text, TextInput, Pressable, StyleSheet, ActivityIndicator } from "react-native";
import { StatusBar } from "expo-status-bar";

// Android emulator: use http://10.0.2.2:4000. Physical phone: use your PC's LAN IP.
const API = "http://localhost:4000";

export default function App() {
  const [items, setItems] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [start, setStart] = useState("2026-12-27");
  const [end, setEnd] = useState("2026-12-28");
  const [message, setMessage] = useState("");
  const [tab, setTab] = useState("Browse");
  const [newName, setNewName] = useState("");
  const [newLocation, setNewLocation] = useState("Hyderabad");
  const [newRate, setNewRate] = useState("300");
  const [newCategory, setNewCategory] = useState("1");

  async function load() {
    try {
      setLoading(true);
      const [a,b] = await Promise.all([fetch(`${API}/api/equipment`),fetch(`${API}/api/bookings`)]);
      if (!a.ok || !b.ok) throw new Error("API response error");
      setItems(await a.json()); setBookings(await b.json());
      setMessage("");
    } catch(e) { setMessage("Cannot connect to backend. Start the backend first."); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  function daysBetween(a,b) {
    const x = Date.parse(a+"T00:00:00Z"), y = Date.parse(b+"T00:00:00Z");
    return Math.round((y-x)/86400000)+1;
  }
  async function book(item) {
    setMessage("");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || end < start) {
      setMessage("Enter valid dates in YYYY-MM-DD format. End date must be on/after start date."); return;
    }
    try {
      const r = await fetch(`${API}/api/bookings`, {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({equipment_id:item.id,customer_id:2,start_date:start,end_date:end})});
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Booking failed");
      setMessage(`Booking confirmed! Total: ₹${data.booking.total_price}`);
      setSelected(null); await load();
    } catch(e) { setMessage(e.message); }
  }
  async function addEquipment() {
    if (!newName.trim() || !newLocation.trim() || Number(newRate) < 0) { setMessage("Enter valid equipment details."); return; }
    try {
      const r = await fetch(`${API}/api/equipment`, {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({owner_id:1,category_id:Number(newCategory),name:newName,location:newLocation,daily_rate:Number(newRate),description:"Owner-added equipment"})});
      const data = await r.json(); if (!r.ok) throw new Error(data.error || "Could not add equipment");
      setMessage("Equipment listing added successfully."); setNewName(""); await load(); setTab("Browse");
    } catch(e) { setMessage(e.message); }
  }

  const Card = ({children}) => <View style={styles.card}>{children}</View>;
  const Action = ({title,onPress}) => <Pressable style={styles.button} onPress={onPress}><Text style={styles.buttonText}>{title}</Text></Pressable>;

  return <SafeAreaView style={styles.safe}>
    <StatusBar style="dark"/>
    <View style={styles.header}><Text style={styles.brand}>Rent<Text style={{color:"#2563eb"}}>Ease</Text></Text><Text style={styles.sub}>Equipment rental, made simple</Text></View>
    <View style={styles.tabs}>
      {["Browse","My Bookings","Owner"].map(t=><Pressable key={t} onPress={()=>{setTab(t);setSelected(null);setMessage("");}} style={[styles.tab,tab===t&&styles.activeTab]}><Text style={[styles.tabText,tab===t&&styles.activeTabText]}>{t}</Text></Pressable>)}
    </View>
    {!!message && <Text style={styles.notice}>{message}</Text>}
    <ScrollView contentContainerStyle={styles.content}>
      {loading ? <ActivityIndicator size="large"/> : tab==="Browse" ? <>
        <Text style={styles.heading}>Available equipment</Text><Text style={styles.muted}>Choose an item to view details and book it.</Text>
        {items.map(item=><Card key={item.id}>
          <View style={styles.row}><Text style={styles.emoji}>{item.category==="Tools"?"🛠️":item.category==="Electronics"?"📽️":item.category==="Garden"?"🌿":"🏗️"}</Text><View style={{flex:1}}><Text style={styles.itemTitle}>{item.name}</Text><Text style={styles.muted}>{item.category} · {item.location}</Text></View><Text style={styles.price}>₹{item.daily_rate}<Text style={styles.per}>/day</Text></Text></View>
          <Text style={styles.description}>{item.description}</Text>
          {selected?.id===item.id ? <View style={styles.bookingBox}>
            <Text style={styles.label}>Start date (YYYY-MM-DD)</Text><TextInput style={styles.input} value={start} onChangeText={setStart}/>
            <Text style={styles.label}>End date (YYYY-MM-DD)</Text><TextInput style={styles.input} value={end} onChangeText={setEnd}/>
            <Text style={styles.estimate}>Estimated total: {daysBetween(start,end)>0?`₹${daysBetween(start,end)*item.daily_rate}`:"Check dates"}</Text>
            <Action title="Confirm booking" onPress={()=>book(item)}/>
          </View> : <Action title="View & Book" onPress={()=>setSelected(item)}/>}
        </Card>)}
      </> : tab==="My Bookings" ? <>
        <Text style={styles.heading}>Booking history</Text>
        {bookings.filter(b=>b.customer_id===2).length===0?<Text style={styles.muted}>No bookings yet. Browse equipment to make your first booking.</Text>:bookings.filter(b=>b.customer_id===2).map(b=><Card key={b.id}><Text style={styles.itemTitle}>{b.equipment_name}</Text><Text style={styles.muted}>{b.start_date} to {b.end_date}</Text><Text style={styles.price}>₹{b.total_price} · {b.status}</Text><Text style={styles.muted}>Pickup: {b.pickup_status} | Return: {b.return_status}</Text></Card>)}
      </> : <>
        <Text style={styles.heading}>Owner dashboard</Text><Text style={styles.muted}>Add a new equipment listing.</Text>
        <Card>
          <Text style={styles.label}>Equipment name</Text><TextInput style={styles.input} placeholder="e.g. Camera" value={newName} onChangeText={setNewName}/>
          <Text style={styles.label}>Location</Text><TextInput style={styles.input} value={newLocation} onChangeText={setNewLocation}/>
          <Text style={styles.label}>Daily rate (₹)</Text><TextInput style={styles.input} keyboardType="numeric" value={newRate} onChangeText={setNewRate}/>
          <Text style={styles.label}>Category ID: 1 Tools, 2 Electronics, 3 Construction, 4 Garden</Text><TextInput style={styles.input} keyboardType="numeric" value={newCategory} onChangeText={setNewCategory}/>
          <Action title="Add equipment" onPress={addEquipment}/>
        </Card>
        <Text style={styles.heading}>Recent booking requests</Text>
        {bookings.map(b=><Card key={b.id}><Text style={styles.itemTitle}>{b.equipment_name}</Text><Text style={styles.muted}>{b.start_date} to {b.end_date} · ₹{b.total_price}</Text><Text style={styles.muted}>Status: {b.status}</Text></Card>)}
      </>}
      <Text style={styles.footer}>Equipment Rental & Booking Platform · Demo version</Text>
    </ScrollView>
  </SafeAreaView>;
}

const styles=StyleSheet.create({
  safe:{flex:1,backgroundColor:"#f4f7fb"},header:{padding:20,paddingBottom:12,backgroundColor:"#fff"},brand:{fontSize:27,fontWeight:"900",color:"#172554"},sub:{color:"#64748b",marginTop:3},tabs:{flexDirection:"row",backgroundColor:"#fff",paddingHorizontal:12,paddingBottom:10,gap:8},tab:{paddingVertical:10,paddingHorizontal:14,borderRadius:20,backgroundColor:"#f1f5f9"},activeTab:{backgroundColor:"#1d4ed8"},tabText:{color:"#475569",fontWeight:"600"},activeTabText:{color:"#fff"},content:{padding:16,paddingBottom:40},heading:{fontSize:22,fontWeight:"800",color:"#172554",marginBottom:5},muted:{color:"#64748b",fontSize:13,marginBottom:8},card:{backgroundColor:"#fff",padding:16,borderRadius:16,marginTop:14,borderWidth:1,borderColor:"#e2e8f0"},row:{flexDirection:"row",alignItems:"center",gap:12},emoji:{fontSize:30},itemTitle:{fontSize:17,fontWeight:"800",color:"#172554"},price:{fontSize:17,fontWeight:"800",color:"#1d4ed8",marginTop:4},per:{fontSize:11,color:"#64748b",fontWeight:"400"},description:{color:"#475569",marginVertical:12},button:{backgroundColor:"#1d4ed8",padding:12,borderRadius:10,alignItems:"center",marginTop:8},buttonText:{color:"#fff",fontWeight:"700"},bookingBox:{marginTop:12,paddingTop:12,borderTopWidth:1,borderColor:"#e2e8f0"},label:{fontSize:13,fontWeight:"700",color:"#334155",marginTop:9,marginBottom:5},input:{backgroundColor:"#f8fafc",borderWidth:1,borderColor:"#cbd5e1",padding:11,borderRadius:9,color:"#0f172a"},estimate:{fontWeight:"800",color:"#0f766e",marginTop:12},notice:{backgroundColor:"#eff6ff",color:"#1e40af",padding:10,marginHorizontal:16,marginTop:10,borderRadius:8},footer:{textAlign:"center",color:"#94a3b8",fontSize:12,marginTop:24}
});
