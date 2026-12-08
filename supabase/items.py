import json
rows=[]
def add(game,p): rows.append((game,p))
lp={'Real Madrid':15,'Milan':7,'Bayern München':6,'Liverpool':6,'Barcelona':5,'Ajax':4,'Inter':3,'Manchester United':3,'Juventus':2,'Benfica':2,'Chelsea':2,'Nottingham Forest':2,'Porto':2,'Celtic':1,'Hamburger SV':1,'Steaua Bukurešt':1,'Marseille':1,'Borussia Dortmund':1,'Feyenoord':1,'Aston Villa':1,'PSV':1,'Crvena zvezda':1,'Manchester City':1,'Paris Saint-Germain':1}
for k,v in lp.items(): add('visanize',{'cat':'lp','label':k,'value':v})
bo={'Lionel Messi':8,'Cristiano Ronaldo':5,'Michel Platini':3,'Johan Cruyff':3,'Marco van Basten':3,'Ronaldo Nazário':2,'Franz Beckenbauer':2,'Alfredo Di Stéfano':2,'Kevin Keegan':2,'Karl-Heinz Rummenigge':2,'Zinedine Zidane':1,'Luka Modrić':1,'Ronaldinho':1,'Kaká':1,'Karim Benzema':1,'Rodri':1,'Ousmane Dembélé':1,'Andrij Ševčenko':1,'Fabio Cannavaro':1,'Rivaldo':1}
for k,v in bo.items(): add('visanize',{'cat':'zlatna','label':k,'value':v})
sp={'Brazil':5,'Njemačka':4,'Italija':4,'Argentina':3,'Francuska':2,'Urugvaj':2,'Engleska':1,'Španjolska':1,'Hrvatska':0,'Nizozemska':0,'Portugal':0,'Belgija':0}
for k,v in sp.items(): add('visanize',{'cat':'sp','label':k,'value':v})
osn={'Manchester United':1878,'Arsenal':1886,'Tottenham':1882,'Liverpool':1892,'Chelsea':1905,'Everton':1878,'Newcastle United':1892,'Barcelona':1899,'Real Madrid':1902,'Atlético Madrid':1903,'Sevilla':1890,'Valencia':1919,'Juventus':1897,'Milan':1899,'Inter':1908,'Napoli':1926,'Roma':1927,'Lazio':1900,'Bayern München':1900,'Borussia Dortmund':1909,'Bayer Leverkusen':1904,'Schalke 04':1904,'Ajax':1900,'Feyenoord':1908,'PSV':1913,'Paris Saint-Germain':1970,'Marseille':1899,'Monaco':1924,'Benfica':1904,'Porto':1893,'Sporting':1906,'Celtic':1887,'Rangers':1872,'Hajduk Split':1911,'Dinamo Zagreb':1945,'Crvena zvezda':1945,'Partizan':1945,'Galatasaray':1905,'Fenerbahçe':1907,'Boca Juniors':1905,'River Plate':1901,'Željezničar':1921,'FK Sarajevo':1946}
for k,v in osn.items(): add('visanize',{'cat':'osnovan','label':k,'value':v})
ev=[('Prvo Svjetsko prvenstvo (Urugvaj)',1930),('Prvo Europsko prvenstvo',1960),('Prva Zlatna lopta (Stanley Matthews)',1956),('Engleska prvak svijeta',1966),('Dinamo Zagreb osvaja Kup velesajamskih gradova',1967),('Maradonina „Božja ruka”',1986),('Crvena zvezda osvaja Kup prvaka',1991),('Danska prvak Europe',1992),('Bosmanova presuda',1995),('Hrvatska osvaja broncu na SP-u',1998),('Grčka prvak Europe',2004),('Messi debitira za Barcelonu',2004),('„Čudo u Istanbulu” – Liverpool protiv Milana',2005),('Zidane udara Materazzija glavom u finalu SP-a',2006),('Cristiano Ronaldo prelazi u Real Madrid',2009),('Španjolska prvak svijeta',2010),('Njemačka pobjeđuje Brazil 7:1',2014),('Leicester City prvak Engleske',2016),('Portugal prvak Europe',2016),('Neymar prelazi u PSG za 222 milijuna eura',2017),('Hrvatska u finalu SP-a u Rusiji',2018),('Argentina prvak svijeta u Kataru',2022),('Prva sezona Premier lige',1992),('Hajduk igra četvrtfinale Lige prvaka',1995),('Njemačka prvak svijeta u Brazilu',2014),('Italija prvak svijeta u Njemačkoj',2006),('Luka Modrić osvaja Zlatnu loptu',2018),('Ajax osvaja Ligu prvaka protiv Milana u Beču',1995)]
for l,y in ev: add('redoslijed',{'label':l,'year':y})
uj=[(['Real Madrid','Atlético Madrid','Rayo Vallecano','Valencia'],3,'Valencia nije iz Madrida.'),
(['Arsenal','Chelsea','Tottenham','Liverpool'],3,'Liverpool nije londonski klub.'),
(['Modrić','Messi','Benzema','Salah'],3,'Salah nije osvojio Zlatnu loptu.'),
(['Brazil','Njemačka','Italija','Nizozemska'],3,'Nizozemska nikad nije bila prvak svijeta.'),
(['Šuker','Kane','Klose','Messi'],3,'Messi nije osvojio Zlatnu kopačku SP-a (Šuker 1998, Klose 2006, Kane 2018).'),
(['Poljud','Maksimir','Rujevica','San Siro'],3,'San Siro nije u Hrvatskoj.'),
(['Ancelotti','Zidane','Guardiola','Wenger'],3,'Wenger nikad nije osvojio Ligu prvaka.'),
(['Ajax','PSV','Feyenoord','Anderlecht'],3,'Anderlecht nije nizozemski klub.'),
(['Benfica','Porto','Sporting','Celta'],3,'Celta je iz Španjolske.'),
(['Grčka','Danska','Portugal','Hrvatska'],3,'Hrvatska nikad nije bila prvak Europe.'),
(['Bayern','Dortmund','Leverkusen','Salzburg'],3,'Salzburg je austrijski klub.'),
(['Liverpool','Manchester United','Chelsea','Arsenal'],3,'Arsenal nikad nije osvojio Ligu prvaka.'),
(['Iniesta','Xavi','Busquets','Xabi Alonso'],3,'Xabi Alonso nikad nije igrao za Barcelonu.'),
(['Mbappé','Griezmann','Pogba','Benzema'],3,'Benzema nije bio u momčadi prvaka svijeta 2018.'),
(['Rangers','Celtic','Aberdeen','Cardiff City'],3,'Cardiff je velški klub.'),
(['Napoli','Roma','Lazio','Sevilla'],3,'Sevilla nije talijanski klub.'),
(['Neuer','Buffon','Casillas','Courtois'],3,'Courtois nije prvak svijeta (Neuer 2014, Buffon 2006, Casillas 2010).'),
(['Kaká','Ronaldinho','Rivaldo','Neymar'],3,'Neymar nije osvojio Zlatnu loptu.'),
(['Porto','Benfica','Celtic','Sporting'],3,'Sporting nikad nije osvojio Kup prvaka ni Ligu prvaka.'),
(['Boban','Šuker','Prosinečki','Modrić'],3,'Modrić nije igrao na SP-u 1998.'),
]
import random
random.seed(7)
for opts,odd,why in uj:
    o=list(range(4)); random.shuffle(o)
    add('uljez',{'options':[opts[i] for i in o],'odd':o.index(odd),'why':why})
vz=[
 [('Osvajači Zlatne lopte',['Modrić','Messi','Benzema','Rodri']),('Igrali za Ajax',['Cruyff','Van Basten','Ibrahimović','Suárez']),('Treneri koji su osvojili Ligu prvaka',['Ancelotti','Guardiola','Klopp','Zidane']),('Stadioni',['Maksimir','Poljud','San Siro','Anfield'])],
 [('Prvaci Europe',['Grčka','Danska','Portugal','Španjolska']),('Londonski klubovi',['Arsenal','Chelsea','Tottenham','West Ham']),('Osvajači Bundeslige',['Bayern','Dortmund','Leverkusen','Stuttgart']),('Vratari',['Buffon','Casillas','Neuer','Courtois'])],
 [('Talijanski klubovi',['Milan','Inter','Juventus','Napoli']),('Zlatna kopačka na SP-u',['Šuker','Klose','Kane','Mbappé']),('Engleski stadioni',['Anfield','Old Trafford','Emirates','Stamford Bridge']),('Treneri s barem 3 naslova Lige prvaka',['Ancelotti','Zidane','Paisley','Guardiola'])],
 [('Igrali za Real Madrid i Barcelonu',['Figo','Ronaldo Nazário','Michael Laudrup','Luis Enrique']),('Nizozemski reprezentativci',['Cruyff','Van Basten','Robben','Van Dijk']),('Igrali za Ajax (nisu Nizozemci)',['Ibrahimović','Suárez','Eriksen','Litmanen']),('Brazilci',['Pelé','Zico','Kaká','Neymar'])],
 [('Hrvatski klubovi',['Hajduk','Dinamo','Rijeka','Osijek']),('Škotski klubovi',['Celtic','Rangers','Aberdeen','Hearts']),('Portugalski klubovi',['Benfica','Porto','Sporting','Braga']),('Nizozemski klubovi',['Ajax','PSV','Feyenoord','AZ'])],
 [('Prvaci svijeta',['Brazil','Njemačka','Italija','Argentina']),('Domaćini SP-a koji nikad nisu bili prvaci',['Katar','Južna Koreja','Švicarska','Švedska']),('Afričke reprezentacije',['Senegal','Kamerun','Gana','Maroko']),('Nordijske zemlje',['Norveška','Danska','Island','Finska'])],
]
for p in vz: add('veze',{'groups':[{'name':n,'items':i} for n,i in p]})
def q(s): return "'"+s.replace("'","''")+"'"
print("insert into public.game_items (game, payload) values\n"+",\n".join(f"({q(g)}, {q(json.dumps(p,ensure_ascii=False))}::jsonb)" for g,p in rows)+";")
