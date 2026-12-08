import json
# ime | reprezentacija | pozicija (gk/def/-) | klubovi | trofeji (ucl, wc, euro, ballon, el)
P = """Luka Modrić|hr|-|rma|ucl ballon
Ivan Rakitić|hr|-|bar|ucl el
Mario Mandžukić|hr|-|bay juv atm|ucl
Ivan Perišić|hr|-|bvb int bay|ucl
Dejan Lovren|hr|def|liv|ucl
Mateo Kovačić|hr|-|int rma che mci|ucl
Davor Šuker|hr|-|rma ars|ucl
Zvonimir Boban|hr|-|mil|ucl
Robert Prosinečki|hr|-|rma bar|ucl
Joško Gvardiol|hr|def|mci|
Danijel Subašić|hr|gk||
Dominik Livaković|hr|gk||
Marcelo Brozović|hr|-|int|
Ivica Olić|hr|-|bay|
Ronaldinho|br|-|psg bar mil|ucl wc ballon
Kaká|br|-|mil rma|ucl wc ballon
Ronaldo Nazário|br|-|bar int rma mil|wc ballon el
Neymar|br|-|bar psg|ucl
Roberto Carlos|br|def|int rma|ucl wc
Cafu|br|def|mil|ucl wc
Dani Alves|br|def|bar juv psg|ucl el
Casemiro|br|-|rma mun|ucl
Thiago Silva|br|def|mil psg che|ucl
Alisson|br|gk|liv|ucl
Vinícius Jr.|br|-|rma|ucl
Rivaldo|br|-|bar mil|ucl wc ballon
Marcelo|br|def|rma|ucl
Ederson|br|gk|mci|ucl
Lionel Messi|ar|-|bar psg|ucl wc ballon
Ángel Di María|ar|-|rma mun psg juv|ucl wc
Sergio Agüero|ar|-|atm mci bar|el
Javier Zanetti|ar|def|int|ucl el
Gonzalo Higuaín|ar|-|rma juv mil che|
Carlos Tévez|ar|-|mun mci juv|ucl
Javier Mascherano|ar|-|liv bar|ucl
Emiliano Martínez|ar|gk|ars|wc
Julián Álvarez|ar|-|mci atm|ucl wc
Lautaro Martínez|ar|-|int|wc
Hernán Crespo|ar|-|int mil che|el
Diego Simeone|ar|-|int atm|el
Zinedine Zidane|fr|-|juv rma|ucl wc euro ballon
Thierry Henry|fr|-|juv ars bar|ucl wc euro
Kylian Mbappé|fr|-|psg rma|wc
Antoine Griezmann|fr|-|atm bar|wc el
N'Golo Kanté|fr|-|che|ucl wc el
Paul Pogba|fr|-|mun juv|wc el
Karim Benzema|fr|-|rma|ucl ballon
Hugo Lloris|fr|gk||wc
Raphaël Varane|fr|def|rma mun|ucl wc
Patrick Vieira|fr|-|mil ars juv int mci|wc euro
Franck Ribéry|fr|-|bay|ucl
Lilian Thuram|fr|def|juv bar|wc euro
Claude Makélélé|fr|-|rma che psg|ucl
Olivier Giroud|fr|-|ars che mil|ucl wc el
Ousmane Dembélé|fr|-|bvb bar psg|ucl wc ballon
Marcel Desailly|fr|def|mil che|ucl wc euro
Xavi|es|-|bar|ucl wc euro
Andrés Iniesta|es|-|bar|ucl wc euro
Sergio Ramos|es|def|rma psg|ucl wc euro
Iker Casillas|es|gk|rma|ucl wc euro
Gerard Piqué|es|def|mun bar|ucl wc euro
Sergio Busquets|es|-|bar|ucl wc euro
Fernando Torres|es|-|atm liv che mil|ucl wc euro el
David Villa|es|-|bar atm|ucl wc euro
Xabi Alonso|es|-|liv rma bay|ucl wc euro
Cesc Fàbregas|es|-|ars bar che|wc euro
Raúl|es|-|rma|ucl
Rodri|es|-|atm mci|ucl euro ballon
Pedri|es|-|bar|euro
Lamine Yamal|es|-|bar|euro
David de Gea|es|gk|atm mun|el
Carles Puyol|es|def|bar|ucl wc euro
Dani Carvajal|es|def|rma|ucl euro
Manuel Neuer|de|gk|bay|ucl wc
Thomas Müller|de|-|bay|ucl wc
Philipp Lahm|de|def|bay|ucl wc
Bastian Schweinsteiger|de|-|bay mun|ucl wc
Toni Kroos|de|-|bay rma|ucl wc
Mesut Özil|de|-|rma ars|wc
Miroslav Klose|de|-|bay|wc
Michael Ballack|de|-|bay che|
Mats Hummels|de|def|bvb bay|wc
İlkay Gündoğan|de|-|bvb mci bar|ucl
Jürgen Klinsmann|de|-|int bay|wc euro el
Lothar Matthäus|de|-|bay int|wc euro ballon el
Kai Havertz|de|-|che ars|ucl
Gianluigi Buffon|it|gk|juv psg|wc el
Andrea Pirlo|it|-|int mil juv|ucl wc
Paolo Maldini|it|def|mil|ucl
Alessandro Del Piero|it|-|juv|ucl wc
Francesco Totti|it|-||wc
Fabio Cannavaro|it|def|int juv rma|wc ballon el
Gennaro Gattuso|it|-|mil|ucl wc
Leonardo Bonucci|it|def|int juv mil|euro
Giorgio Chiellini|it|def|juv|euro
Gianluigi Donnarumma|it|gk|mil psg mci|ucl euro
Christian Vieri|it|-|juv atm int mil|
Roberto Baggio|it|-|juv mil int|ballon el
Filippo Inzaghi|it|-|juv mil|ucl wc
Alessandro Nesta|it|def|mil|ucl wc
David Beckham|en|-|mun rma mil psg|ucl
Wayne Rooney|en|-|mun|ucl
Steven Gerrard|en|-|liv|ucl el
Frank Lampard|en|-|che mci|ucl el
John Terry|en|def|che|ucl
Harry Kane|en|-|bay|
Jude Bellingham|en|-|bvb rma|ucl
Rio Ferdinand|en|def|mun|ucl
Ashley Cole|en|def|ars che|ucl
Raheem Sterling|en|-|liv mci che ars|
Jack Grealish|en|-|mci|ucl
Michael Owen|en|-|liv rma mun|ballon el
Trent Alexander-Arnold|en|def|liv rma|ucl
Cristiano Ronaldo|pt|-|mun rma juv|ucl euro ballon
Luís Figo|pt|-|bar rma int|ucl ballon
Deco|pt|-|bar che|ucl
Pepe|pt|def|rma|ucl euro
Bernardo Silva|pt|-|mci|ucl
Bruno Fernandes|pt|-|mun|
João Cancelo|pt|def|int juv mci bay bar|
Rúben Dias|pt|def|mci|ucl
Johan Cruyff|nl|-|aja bar|ucl ballon
Marco van Basten|nl|-|aja mil|ucl euro ballon
Ruud Gullit|nl|-|mil che|ucl euro ballon
Frank Rijkaard|nl|-|aja mil|ucl euro
Clarence Seedorf|nl|-|aja rma int mil|ucl
Edwin van der Sar|nl|gk|aja juv mun|ucl
Dennis Bergkamp|nl|-|aja int ars|el
Arjen Robben|nl|-|che rma bay|ucl
Robin van Persie|nl|-|ars mun|
Virgil van Dijk|nl|def|liv|ucl
Frenkie de Jong|nl|-|aja bar|
Wesley Sneijder|nl|-|aja rma int|ucl
Patrick Kluivert|nl|-|aja mil bar|ucl
Edgar Davids|nl|-|aja mil juv int bar|ucl
Zlatan Ibrahimović|se|-|aja juv int bar mil psg mun|el
Andriy Shevchenko|ua|-|mil che|ucl ballon
Didier Drogba|ci|-|che|ucl
Samuel Eto'o|cm|-|rma bar int che|ucl
Mohamed Salah|eg|-|che liv|ucl
Erling Haaland|no|-|bvb mci|ucl
Kevin De Bruyne|be|-|che mci|ucl
Eden Hazard|be|-|che rma|ucl el
Thibaut Courtois|be|gk|atm che rma|ucl el
Luis Suárez|uy|-|aja liv bar atm|ucl
Pavel Nedvěd|cz|-|juv|ballon
George Weah|lr|-|mil psg che|ballon
Romelu Lukaku|be|-|che mun int|
Robert Lewandowski|pl|-|bvb bay bar|ucl
Jan Oblak|si|gk|atm|el"""
rows = []
for line in P.strip().split('\n'):
    name, nat, pos, clubs, tr = line.split('|')
    tags = [f'nat:{nat}'] + [f'club:{c}' for c in clubs.split()] + tr.split() + ([pos] if pos != '-' else [])
    rows.append({'name': name, 'tags': tags})
vals = ',\n'.join("('bingo', %s::jsonb)" % ("'" + json.dumps(r, ensure_ascii=False).replace("'", "''") + "'") for r in rows)
open('/home/claude/seed/bingo.sql', 'w').write(f"insert into game_items (game, payload) values\n{vals};\n")
print(len(rows))
