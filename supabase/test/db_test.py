import pgserver, psycopg, uuid, json, sys
srv=pgserver.get_server("/tmp/pgdata", cleanup_mode="delete")
uri=srv.get_uri()
admin=psycopg.connect(uri,autocommit=True)
admin.execute(open("/tmp/mock_supabase.sql").read())
sql=open("/home/claude/parkbnb/supabase/schema.sql").read()
admin.execute(sql); admin.execute(sql)   # second run proves idempotency
print("schema applied twice OK")

def mkuser(role,name,phone):
    uid=str(uuid.uuid4())
    admin.execute("insert into auth.users(id,email,raw_user_meta_data) values (%s,%s,%s)",(uid,name+"@x.test",json.dumps({"role":role,"name":name,"phone":phone})))
    return uid
owner=mkuser("owner","Hosty","9000000001"); cust=mkuser("customer","Cust","9000000002"); cust2=mkuser("customer","Cust2","9000000003")
hack=mkuser("admin","Sneaky","9000000004")      # tries to self-select admin
adm=mkuser("customer","Boss","9000000005"); admin.execute("update profiles set role='admin' where id=%s",(adm,))
print("self-selected admin role ->",admin.execute("select role from profiles where id=%s",(hack,)).fetchone()[0])

def as_(uid,role="authenticated"):
    c=psycopg.connect(uri,autocommit=True)
    c.execute(f"set role {role}")
    if uid: c.execute("select set_config('request.jwt.claim.sub',%s,false)",(uid,))
    return c
def tryq(c,q,a=()):
    try:
        cur=c.execute(q,a); 
        try: return ("ok",cur.fetchall())
        except psycopg.ProgrammingError: return ("ok",None)
    except Exception as e:
        return ("err",str(e).split("\n")[0])
ok=True
def check(name,cond):
    global ok; ok&=bool(cond); print(("PASS " if cond else "FAIL ")+name)

O=as_(owner); C=as_(cust); C2=as_(cust2); A=as_(adm); G=as_(None,"anon")
lid=str(uuid.uuid4())
rates=json.dumps({"b":{"h":49,"d":99,"m":1999},"c":{"h":73,"d":148,"m":2998}})
r=tryq(O,"insert into listings(id,name,area,rates) values (%s,'Aspen Parking','Raheja',%s)",(lid,rates)); check("owner can create listing",r[0]=="ok")
for i,t in enumerate(["car","car","bike"]): tryq(O,"insert into slots(listing_id,idx,vehicle_type) values (%s,%s,%s)",(lid,i,t))
r=tryq(C,"insert into listings(name,area,rates) values ('x','yy',%s)",(rates,)); check("customer cannot create listing",r[0]=="err")
r=tryq(O,"insert into listings(name,area,rates) values ('Bad','Raheja',%s)",(json.dumps({"b":{"h":49},"c":{"h":100}}),)); check("car rate > bike+50% rejected",r[0]=="err")
r=tryq(O,"update listings set noc_status='verified' where id=%s",(lid,)); check("owner cannot self-verify (column privilege)",r[0]=="err")
r=tryq(G,"select count(*) from listings"); check("anon sees no unverified listing",r[1][0][0]==0)
r=tryq(C,"select count(*) from listings"); check("customer sees no unverified listing",r[1][0][0]==0)
r=tryq(O,"select count(*) from listings"); check("owner sees own pending listing",r[1][0][0]==1)
r=tryq(O,"select submit_noc(%s,%s)",(lid,owner+"/"+lid+".jpg")); check("owner submits NOC",r[0]=="ok")
r=tryq(O,"select submit_noc(%s,%s)",(lid,cust+"/x.jpg")); check("NOC path must be in own folder",r[0]=="err")
r=tryq(O,"select admin_set_noc(%s,'verified')",(lid,)); check("owner cannot call admin_set_noc",r[0]=="err")
r=tryq(A,"select admin_set_noc(%s,'verified')",(lid,)); check("admin verifies NOC",r[0]=="ok")
r=tryq(G,"select count(*) from listings"); check("anon now sees verified listing",r[1][0][0]==1)
r=tryq(G,"select count(*) from slots"); check("anon sees slots of verified listing",r[1][0][0]==3)
import datetime as d
today=(d.datetime.utcnow()+d.timedelta(hours=5,minutes=30)).date()
tomorrow=today+d.timedelta(days=1)
r=tryq(G,"select book_slot(%s,0,%s,'d',1,'MH03AB1234')",(lid,today)); check("anon cannot book",r[0]=="err")
r=tryq(O,"select book_slot(%s,0,%s,'d',1,'MH03AB1234')",(lid,today)); check("owner cannot book (customers only)",r[0]=="err" and "customers_only" in r[1])
r=tryq(C,"select to_jsonb(book_slot(%s,0,%s,'d',2,'mh 03-ab 1234'))",(lid,today)); check("customer books car slot 2 days",r[0]=="ok"); print("   ->",r[1] if r[0]=="err" else "")
bd=r[1][0][0]; bd["end_date"]=d.date.fromisoformat(bd["end_date"]); check("amount computed server-side = 148*2",float(bd["amount"])==296.0 and bd["code"].startswith("PB"))
check("vehicle normalised",bd["vehicle_no"]=="MH03AB1234")
check("daily end_date = start+1",bd["end_date"]==today+d.timedelta(days=1))
r=tryq(C2,"select book_slot(%s,0,%s,'d',1,'MH04CD5678')",(lid,tomorrow)); check("overlapping booking -> slot_taken",r[0]=="err" and "slot_taken" in r[1])
r=tryq(C2,"select book_slot(%s,0,%s,'d',1,'MH04CD5678')",(lid,today+d.timedelta(days=2))); check("adjacent free dates OK",r[0]=="ok")
r=tryq(C2,"select book_slot(%s,2,%s,'h',3,'MH04CD5678')",(lid,today)); check("bike slot hourly OK",r[0]=="ok")
r=tryq(C2,"select amount from bookings where listing_id=%s and slot_idx=2",(lid,)); check("bike hourly 49*3=147",float(r[1][0][0])==147.0)
r=tryq(C,"select book_slot(%s,1,%s,'d',1,'AB')",(lid,today)); check("bad vehicle rejected",r[0]=="err" and "bad_vehicle" in r[1])
r=tryq(C,"select book_slot(%s,1,%s,'d',1,'MH03AB1234')",(lid,today-d.timedelta(days=3))); check("past date rejected",r[0]=="err" and "bad_date" in r[1])
r=tryq(C,"select book_slot(%s,1,%s,'d',99,'MH03AB1234')",(lid,today)); check("quantity capped",r[0]=="err" and "bad_quantity" in r[1])
r=tryq(C,"insert into bookings(code,listing_id,slot_idx,vehicle_type,customer_id,listing_name,listing_area,vehicle_no,plan,qty,start_date,end_date,amount) values ('X',%s,1,'car',%s,'a','b','c','d',1,%s,%s,1)",(lid,cust,today,today)); check("direct booking insert blocked",r[0]=="err")
r=tryq(C2,"select count(*) from bookings"); check("customer2 sees only own bookings",r[1][0][0]==2)
r=tryq(C,"select count(*) from bookings"); check("customer sees own booking only",r[1][0][0]==1)
r=tryq(O,"select count(*) from bookings"); check("owner sees all bookings of own listing",r[1][0][0]==3)
r=tryq(G,"select count(*) from slot_busy"); check("anyone sees availability (no personal data)",r[1][0][0]==3)
r=tryq(G,"select count(*) from bookings"); check("anon cannot read bookings",r[0]=="err")
r=tryq(C2,"select cancel_booking((select id from bookings where customer_id=%s limit 1))",(cust,)); check("customer2 cannot cancel others' booking",r[0]=="err")
r=tryq(C,"select (cancel_booking((select id from bookings where customer_id=%s limit 1))).status",(cust,)); check("customer cancels own booking",r[0]=="ok" and r[1][0][0]=="cancelled")
r=tryq(C2,"select book_slot(%s,0,%s,'d',1,'MH04CD5678')",(lid,today)); check("cancelled dates are free again",r[0]=="ok")
r=tryq(O,"select (cancel_booking((select id from bookings where customer_id=%s and slot_idx=2 limit 1))).status",(cust2,)); check("owner can free a slot",r[0]=="ok")
r=tryq(C,"update profiles set role='admin' where id=%s",(cust,)); check("cannot self-promote to admin",r[0]=="err")
r=tryq(C,"select count(*) from profiles"); check("customer sees only own profile",r[1][0][0]==1)
r=tryq(A,"select count(*) from profiles"); check("admin sees all profiles",r[1][0][0]==5)
r=tryq(O,"insert into storage.objects(bucket_id,name) values ('listing-media',%s)",(owner+"/"+lid+"/main.jpg",)); check("owner uploads media to own folder",r[0]=="ok")
r=tryq(O,"insert into storage.objects(bucket_id,name) values ('listing-media',%s)",(cust+"/x/main.jpg",)); check("cannot upload into another user's folder",r[0]=="err")
tryq(O,"insert into storage.objects(bucket_id,name) values ('noc-docs',%s)",(owner+"/"+lid+".jpg",))
r=tryq(C,"select count(*) from storage.objects where bucket_id='noc-docs'"); check("customer cannot read NOC docs",r[1][0][0]==0)
r=tryq(A,"select count(*) from storage.objects where bucket_id='noc-docs'"); check("admin can read NOC docs",r[1][0][0]==1)
r=tryq(C,"delete from listings where id=%s",(lid,)); check("customer cannot delete listing",r[1] is None and admin.execute("select count(*) from listings").fetchone()[0]==1)
r=tryq(A,"delete from listings where id=%s",(lid,)); check("admin can delete listing (cascade)",admin.execute("select count(*) from listings").fetchone()[0]==0 and admin.execute("select count(*) from slot_busy").fetchone()[0]==0)
print("ALL OK" if ok else "SOME FAILED"); sys.exit(0 if ok else 1)
