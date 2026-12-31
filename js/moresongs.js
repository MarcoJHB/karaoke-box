// More US hits: artist|title|year first released. These come without a video. stock.js finds one before a song can come up.
const LIST = `
The Everly Brothers|Cathy's Clown|1960
Brenda Lee|I'm Sorry|1960
Elvis Presley|It's Now or Never|1960
Elvis Presley|Are You Lonesome Tonight?|1960
The Drifters|Save the Last Dance for Me|1960
Etta James|At Last|1960
The Shirelles|Will You Love Me Tomorrow|1960
Ricky Nelson|Travelin' Man|1961
Patsy Cline|Crazy|1961
Dion|Runaround Sue|1961
Ray Charles|I Can't Stop Loving You|1962
The Beach Boys|Surfin' Safari|1962
The Four Seasons|Big Girls Don't Cry|1962
Bobby Vinton|Blue Velvet|1963
Lesley Gore|It's My Party|1963
The Kingsmen|Louie Louie|1963
The Crystals|Then He Kissed Me|1963
The Trashmen|Surfin' Bird|1963
Martha and the Vandellas|Dancing in the Street|1964
Manfred Mann|Do Wah Diddy Diddy|1964
The Animals|The House of the Rising Sun|1964
The Beach Boys|I Get Around|1964
The Kinks|You Really Got Me|1964
The Shangri-Las|Leader of the Pack|1964
The Beatles|Can't Buy Me Love|1964
The Beatles|A Hard Day's Night|1964
The Beatles|Yesterday|1965
The Beatles|Yellow Submarine|1966
The Beatles|All You Need Is Love|1967
The Beatles|Come Together|1969
The Byrds|Mr. Tambourine Man|1965
The Rolling Stones|(I Can't Get No) Satisfaction|1965
Sonny & Cher|I Got You Babe|1965
The Righteous Brothers|Unchained Melody|1965
Wilson Pickett|In the Midnight Hour|1965
Bob Dylan|Like a Rolling Stone|1965
The McCoys|Hang On Sloopy|1965
Percy Sledge|When a Man Loves a Woman|1966
The Troggs|Wild Thing|1966
The Lovin' Spoonful|Summer in the City|1966
Sam & Dave|Soul Man|1967
Procol Harum|A Whiter Shade of Pale|1967
Scott McKenzie|San Francisco|1967
Jimi Hendrix|Purple Haze|1967
Jefferson Airplane|Somebody to Love|1967
Frankie Valli|Can't Take My Eyes Off You|1967
Marvin Gaye|Ain't No Mountain High Enough|1967
Aretha Franklin|(You Make Me Feel Like) A Natural Woman|1967
Aretha Franklin|Think|1968
Dusty Springfield|Son of a Preacher Man|1968
Steppenwolf|Magic Carpet Ride|1968
Tommy James and the Shondells|Mony Mony|1968
Creedence Clearwater Revival|Proud Mary|1969
Creedence Clearwater Revival|Bad Moon Rising|1969
The Archies|Sugar, Sugar|1969
David Bowie|Space Oddity|1969
The 5th Dimension|Aquarius/Let the Sunshine In|1969
The Jackson 5|ABC|1970
The Jackson 5|I'll Be There|1970
Edwin Starr|War|1970
Carpenters|(They Long to Be) Close to You|1970
Black Sabbath|Paranoid|1970
Creedence Clearwater Revival|Have You Ever Seen the Rain|1970
George Harrison|My Sweet Lord|1970
Stevie Wonder|Signed, Sealed, Delivered (I'm Yours)|1970
Neil Diamond|Cracklin' Rosie|1970
Bill Withers|Ain't No Sunshine|1971
Rod Stewart|Maggie May|1971
Janis Joplin|Me and Bobby McGee|1971
Al Green|Let's Stay Together|1971
The Who|Baba O'Riley|1971
Elton John|Tiny Dancer|1971
Elton John|Crocodile Rock|1972
Looking Glass|Brandy (You're a Fine Girl)|1972
Johnny Nash|I Can See Clearly Now|1972
The O'Jays|Love Train|1972
Roberta Flack|Killing Me Softly with His Song|1973
Elton John|Goodbye Yellow Brick Road|1973
Paul McCartney & Wings|Live and Let Die|1973
Paul McCartney & Wings|Band on the Run|1973
Aerosmith|Dream On|1973
Barry White|Can't Get Enough of Your Love, Babe|1974
Bachman-Turner Overdrive|You Ain't Seen Nothing Yet|1974
Labelle|Lady Marmalade|1974
Bob Marley|No Woman, No Cry|1974
Kiss|Rock and Roll All Nite|1975
Aerosmith|Walk This Way|1975
Bruce Springsteen|Born to Run|1975
Hot Chocolate|You Sexy Thing|1975
ABBA|SOS|1975
ABBA|Fernando|1976
ABBA|Knowing Me, Knowing You|1976
ABBA|Take a Chance on Me|1977
Wild Cherry|Play That Funky Music|1976
Blue Öyster Cult|(Don't Fear) The Reaper|1976
Thin Lizzy|The Boys Are Back in Town|1976
Elton John|Don't Go Breaking My Heart|1976
Stevie Wonder|Isn't She Lovely|1976
Stevie Wonder|Sir Duke|1976
Daryl Hall & John Oates|Rich Girl|1976
Bee Gees|How Deep Is Your Love|1977
Bee Gees|Night Fever|1977
Donna Summer|I Feel Love|1977
Fleetwood Mac|Don't Stop|1977
Fleetwood Mac|The Chain|1977
Kansas|Dust in the Wind|1977
Queen|We Are the Champions|1977
Eric Clapton|Wonderful Tonight|1977
Electric Light Orchestra|Mr. Blue Sky|1977
Commodores|Easy|1977
David Bowie|Heroes|1977
Billy Joel|My Life|1978
Gerry Rafferty|Baker Street|1978
John Travolta & Olivia Newton-John|You're the One That I Want|1978
John Travolta & Olivia Newton-John|Summer Nights|1978
Rod Stewart|Da Ya Think I'm Sexy?|1978
Michael Jackson|Rock with You|1979
The Buggles|Video Killed the Radio Star|1979
Anita Ward|Ring My Bell|1979
Supertramp|The Logical Song|1979
Electric Light Orchestra|Don't Bring Me Down|1979
Earth, Wind & Fire|Boogie Wonderland|1979
Queen|Crazy Little Thing Called Love|1979
The Clash|London Calling|1979
Donna Summer|Bad Girls|1979
Diana Ross|Upside Down|1980
Diana Ross|I'm Coming Out|1980
Blondie|The Tide Is High|1980
Billy Joel|It's Still Rock and Roll to Me|1980
Daryl Hall & John Oates|You Make My Dreams|1980
ABBA|The Winner Takes It All|1980
ABBA|Super Trouper|1980
Queen & David Bowie|Under Pressure|1981
Joan Jett & the Blackhearts|I Love Rock 'n' Roll|1981
The Go-Go's|Our Lips Are Sealed|1981
Stevie Nicks|Edge of Seventeen|1981
Kim Wilde|Kids in America|1981
Soft Cell|Tainted Love|1981
The Human League|Don't You Want Me|1981
Kim Carnes|Bette Davis Eyes|1981
Dexys Midnight Runners|Come On Eileen|1982
Duran Duran|Hungry Like the Wolf|1982
Duran Duran|Rio|1982
Culture Club|Do You Really Want to Hurt Me|1982
The Clash|Should I Stay or Should I Go|1982
A Flock of Seagulls|I Ran (So Far Away)|1982
John Mellencamp|Jack & Diane|1982
The Weather Girls|It's Raining Men|1982
Laura Branigan|Gloria|1982
Toto|Rosanna|1982
Michael Jackson|Thriller|1982
Prince|1999|1982
Prince|Little Red Corvette|1982
Culture Club|Karma Chameleon|1983
David Bowie|Let's Dance|1983
Cyndi Lauper|Time After Time|1983
Spandau Ballet|True|1983
UB40|Red Red Wine|1983
Yes|Owner of a Lonely Heart|1983
Nena|99 Luftballons|1983
Madonna|Holiday|1983
Madonna|Borderline|1983
Elton John|I'm Still Standing|1983
Journey|Separate Ways (Worlds Apart)|1983
Prince|When Doves Cry|1984
Prince|Let's Go Crazy|1984
Madonna|Material Girl|1984
Queen|Radio Ga Ga|1984
Twisted Sister|We're Not Gonna Take It|1984
Scorpions|Rock You Like a Hurricane|1984
Alphaville|Forever Young|1984
Chaka Khan|I Feel for You|1984
Bryan Adams|Summer of '69|1984
Dead or Alive|You Spin Me Round (Like a Record)|1984
Don Henley|The Boys of Summer|1984
Phil Collins|Against All Odds|1984
Stevie Wonder|I Just Called to Say I Love You|1984
Madonna|Into the Groove|1985
Huey Lewis and the News|The Power of Love|1985
Starship|We Built This City|1985
Robert Palmer|Addicted to Love|1985
Whitney Houston|Greatest Love of All|1985
Whitney Houston|Saving All My Love for You|1985
Run-DMC|Walk This Way|1986
Run-DMC|It's Tricky|1986
Beastie Boys|(You Gotta) Fight for Your Right (To Party!)|1986
Peter Gabriel|Sledgehammer|1986
Bon Jovi|You Give Love a Bad Name|1986
Genesis|Invisible Touch|1986
Bananarama|Venus|1986
Prince|Kiss|1986
Madonna|Papa Don't Preach|1986
Madonna|La Isla Bonita|1986
Cyndi Lauper|True Colors|1986
Janet Jackson|Nasty|1986
The Bangles|Manic Monday|1986
U2|With or Without You|1987
U2|I Still Haven't Found What I'm Looking For|1987
George Michael|Faith|1987
Michael Jackson|Bad|1987
Michael Jackson|Man in the Mirror|1987
Michael Jackson|The Way You Make Me Feel|1987
Bill Medley & Jennifer Warnes|(I've Had) The Time of My Life|1987
Belinda Carlisle|Heaven Is a Place on Earth|1987
Los Lobos|La Bamba|1987
INXS|Need You Tonight|1987
Def Leppard|Pour Some Sugar on Me|1987
Guns N' Roses|Welcome to the Jungle|1987
Guns N' Roses|Paradise City|1987
Poison|Every Rose Has Its Thorn|1988
Fine Young Cannibals|She Drives Me Crazy|1988
The Proclaimers|I'm Gonna Be (500 Miles)|1988
The Beach Boys|Kokomo|1988
Paula Abdul|Straight Up|1988
The Bangles|Eternal Flame|1988
The B-52's|Love Shack|1989
Tom Petty|Free Fallin'|1989
Technotronic|Pump Up the Jam|1989
Phil Collins|Another Day in Paradise|1989
Alannah Myles|Black Velvet|1989
Depeche Mode|Personal Jesus|1989
Cher|If I Could Turn Back Time|1989
Depeche Mode|Enjoy the Silence|1990
George Michael|Freedom! '90|1990
Deee-Lite|Groove Is in the Heart|1990
Snap!|The Power|1990
Wilson Phillips|Hold On|1990
Extreme|More Than Words|1990
Divinyls|I Touch Myself|1990
EMF|Unbelievable|1990
Scorpions|Wind of Change|1990
Mariah Carey|Vision of Love|1990
New Kids on the Block|Step by Step|1990
Right Said Fred|I'm Too Sexy|1991
Marky Mark and the Funky Bunch|Good Vibrations|1991
Naughty by Nature|O.P.P.|1991
Red Hot Chili Peppers|Under the Bridge|1991
Pearl Jam|Alive|1991
Nirvana|Come as You Are|1991
Metallica|Enter Sandman|1991
Bryan Adams|(Everything I Do) I Do It for You|1991
Guns N' Roses|November Rain|1991
U2|One|1991
Michael Jackson|Heal the World|1991
Michael Jackson|Remember the Time|1991
Kris Kross|Jump|1992
Billy Ray Cyrus|Achy Breaky Heart|1992
Rage Against the Machine|Killing in the Name|1992
Eric Clapton|Tears in Heaven|1992
Dr. Dre|Nuthin' but a "G" Thang|1992
4 Non Blondes|What's Up?|1992
Snap!|Rhythm Is a Dancer|1992
En Vogue|My Lovin' (You're Never Gonna Get It)|1992
Whitney Houston|I'm Every Woman|1992
2 Unlimited|No Limit|1993
Meat Loaf|I'd Do Anything for Love (But I Won't Do That)|1993
Mariah Carey|Dreamlover|1993
Mariah Carey|Hero|1993
Salt-N-Pepa|Whatta Man|1993
Counting Crows|Mr. Jones|1993
Beck|Loser|1993
Sheryl Crow|All I Wanna Do|1993
Janet Jackson|That's the Way Love Goes|1993
Céline Dion|The Power of Love|1993
Crash Test Dummies|Mmm Mmm Mmm Mmm|1993
The Offspring|Self Esteem|1994
Ini Kamoze|Here Comes the Hotstepper|1994
TLC|Waterfalls|1994
TLC|Creep|1994
The Notorious B.I.G.|Juicy|1994
Boyz II Men|I'll Make Love to You|1994
Bon Jovi|Always|1994
Oasis|Live Forever|1994
Alanis Morissette|You Oughta Know|1995
Coolio|Gangsta's Paradise|1995
Shaggy|Boombastic|1995
Oasis|Don't Look Back in Anger|1995
Michael Jackson|You Are Not Alone|1995
Michael Jackson|They Don't Care About Us|1995
Mariah Carey|Always Be My Baby|1995
No Doubt|Don't Speak|1995
No Doubt|Just a Girl|1995
Mark Morrison|Return of the Mack|1996
The Cardigans|Lovefool|1996
Blackstreet|No Diggity|1996
Sublime|Santeria|1996
Spice Girls|Say You'll Be There|1996
Céline Dion|It's All Coming Back to Me Now|1996
Ginuwine|Pony|1996
Spice Girls|Spice Up Your Life|1997
Savage Garden|Truly Madly Deeply|1997
Robyn|Show Me Love|1997
Puff Daddy|I'll Be Missing You|1997
The Notorious B.I.G.|Mo Money Mo Problems|1997
Will Smith|Gettin' Jiggy wit It|1997
Will Smith|Men in Black|1997
Backstreet Boys|As Long as You Love Me|1997
Shania Twain|You're Still the One|1997
Shania Twain|That Don't Impress Me Much|1997
Blur|Song 2|1997
Foo Fighters|Everlong|1997
Radiohead|Karma Police|1997
Green Day|Good Riddance (Time of Your Life)|1997
Aerosmith|I Don't Want to Miss a Thing|1998
Fatboy Slim|Praise You|1998
Lauryn Hill|Doo Wop (That Thing)|1998
Brandy & Monica|The Boy Is Mine|1998
Stardust|Music Sounds Better with You|1998
New Radicals|You Get What You Give|1998
Madonna|Ray of Light|1998
2Pac|Changes|1998
Britney Spears|(You Drive Me) Crazy|1999
Jennifer Lopez|If You Had My Love|1999
Jennifer Lopez|Waiting for Tonight|1999
Eminem|My Name Is|1999
Limp Bizkit|Nookie|1999
Dr. Dre|Still D.R.E.|1999
Destiny's Child|Bills, Bills, Bills|1999
Destiny's Child|Jumpin', Jumpin'|1999
Red Hot Chili Peppers|Otherside|1999
Red Hot Chili Peppers|Scar Tissue|1999
Len|Steal My Sunshine|1999
Vengaboys|We're Going to Ibiza!|1999
Papa Roach|Last Resort|2000
Linkin Park|In the End|2000
NSYNC|It's Gonna Be Me|2000
Nelly|Ride wit Me|2000
OutKast|Ms. Jackson|2000
Wheatus|Teenage Dirtbag|2000
Shaggy|It Wasn't Me|2000
Eminem|Stan|2000
Madonna|Music|2000
U2|Beautiful Day|2000
Destiny's Child|Independent Women|2000
Nelly Furtado|I'm Like a Bird|2000
Sophie Ellis-Bextor|Murder on the Dancefloor|2001
Daft Punk|Harder, Better, Faster, Stronger|2001
Jimmy Eat World|The Middle|2001
P!nk|Get the Party Started|2001
Christina Aguilera|Lady Marmalade|2001
Britney Spears|I'm a Slave 4 U|2001
Destiny's Child|Bootylicious|2001
Enrique Iglesias|Hero|2001
Vanessa Carlton|A Thousand Miles|2002
Norah Jones|Don't Know Why|2002
Avril Lavigne|Sk8er Boi|2002
Christina Aguilera|Dirrty|2002
Christina Aguilera|Beautiful|2002
Coldplay|Clocks|2002
Coldplay|The Scientist|2002
Nelly|Dilemma|2002
Missy Elliott|Work It|2002
Sean Paul|Get Busy|2002
t.A.T.u.|All the Things She Said|2002
Maroon 5|This Love|2002
Maroon 5|She Will Be Loved|2002
Justin Timberlake|Rock Your Body|2002
Red Hot Chili Peppers|Can't Stop|2002
Jay-Z|99 Problems|2003
Britney Spears|Toxic|2003
Beyoncé|Baby Boy|2003
Hoobastank|The Reason|2003
Franz Ferdinand|Take Me Out|2004
James Blunt|You're Beautiful|2004
Gwen Stefani|Hollaback Girl|2004
Green Day|American Idiot|2004
Kelly Clarkson|Because of You|2004
Akon|Lonely|2004
Ciara|Goodies|2004
My Chemical Romance|Helena|2004
Daniel Powter|Bad Day|2005
Rihanna|Pon de Replay|2005
Panic! at the Disco|I Write Sins Not Tragedies|2005
The Black Eyed Peas|My Humps|2005
The Black Eyed Peas|Pump It|2005
Madonna|Hung Up|2005
Sean Paul|Temperature|2005
Foo Fighters|Best of You|2005
Nickelback|Photograph|2005
Nickelback|Rockstar|2005
The Fray|How to Save a Life|2005
Plain White T's|Hey There Delilah|2005
Rihanna|SOS|2006
Snow Patrol|Chasing Cars|2006
Gnarls Barkley|Crazy|2006
Nelly Furtado|Promiscuous|2006
Nelly Furtado|Maneater|2006
My Chemical Romance|Welcome to the Black Parade|2006
Beyoncé|Irreplaceable|2006
Akon|Smack That|2006
Fergie|Big Girls Don't Cry|2006
Red Hot Chili Peppers|Snow (Hey Oh)|2006
Muse|Supermassive Black Hole|2006
Avril Lavigne|Girlfriend|2007
Rihanna|Don't Stop the Music|2007
Timbaland|The Way I Are|2007
Paramore|Misery Business|2007
Mika|Grace Kelly|2007
Sean Kingston|Beautiful Girls|2007
Colbie Caillat|Bubbly|2007
Leona Lewis|Bleeding Love|2007
Britney Spears|Gimme More|2007
Linkin Park|What I've Done|2007
Jordin Sparks|No Air|2007
M.I.A.|Paper Planes|2007
Lady Gaga|Just Dance|2008
Lady Gaga|Paparazzi|2008
Beyoncé|Halo|2008
Britney Spears|Womanizer|2008
P!nk|So What|2008
Rihanna|Disturbia|2008
Katy Perry|I Kissed a Girl|2008
Taylor Swift|You Belong with Me|2008
Kanye West|Heartless|2008
T.I.|Live Your Life|2008
Duffy|Mercy|2008
The All-American Rejects|Gives You Hell|2008
Florence and the Machine|Dog Days Are Over|2008
Lady Gaga|Telephone|2009
The Black Eyed Peas|Boom Boom Pow|2009
Pitbull|I Know You Want Me (Calle Ocho)|2009
La Roux|Bulletproof|2009
Jason Derulo|Whatcha Say|2009
Iyaz|Replay|2009
Jay Sean|Down|2009
Train|Hey, Soul Sister|2009
Shakira|She Wolf|2009
Flo Rida|Right Round|2009
Miley Cyrus|The Climb|2009
Muse|Uprising|2009
Rihanna|Rude Boy|2009
Kesha|We R Who We R|2010
Taio Cruz|Dynamite|2010
B.o.B|Airplanes|2010
Katy Perry|Teenage Dream|2010
Katy Perry|Last Friday Night (T.G.I.F.)|2010
Usher|OMG|2010
Usher|DJ Got Us Fallin' in Love|2010
Nicki Minaj|Super Bass|2010
Bruno Mars|Grenade|2010
Bruno Mars|The Lazy Song|2010
Rihanna|Only Girl (In the World)|2010
Shakira|Waka Waka (This Time for Africa)|2010
P!nk|Raise Your Glass|2010
Eminem|Not Afraid|2010
Adele|Set Fire to the Rain|2011
LMFAO|Sexy and I Know It|2011
Calvin Harris|Feel So Close|2011
Lana Del Rey|Video Games|2011
The Wanted|Glad You Came|2011
Kelly Clarkson|Stronger (What Doesn't Kill You)|2011
Lady Gaga|Born This Way|2011
Lady Gaga|The Edge of Glory|2011
Beyoncé|Run the World (Girls)|2011
Beyoncé|Love on Top|2011
Coldplay|Paradise|2011
Pitbull|Give Me Everything|2011
David Guetta|Titanium|2011
Jennifer Lopez|On the Floor|2011
Avicii|Levels|2011
Of Monsters and Men|Little Talks|2011
Taylor Swift|I Knew You Were Trouble|2012
Taylor Swift|22|2012
Nicki Minaj|Starships|2012
Rihanna|Diamonds|2012
Rihanna|Stay|2012
Adele|Skyfall|2012
Bruno Mars|When I Was Your Man|2012
Maroon 5|Payphone|2012
Swedish House Mafia|Don't You Worry Child|2012
Lana Del Rey|Summertime Sadness|2012
Flo Rida|Whistle|2012
fun.|Some Nights|2012
Phillip Phillips|Home|2012
Icona Pop|I Love It|2012
will.i.am|Scream & Shout|2012
Zedd|Clarity|2012
Imagine Dragons|Demons|2012
Florida Georgia Line|Cruise|2012
P!nk|Just Give Me a Reason|2012
Kesha|Die Young|2012
Justin Timberlake|Mirrors|2013
Eminem|The Monster|2013
Katy Perry|Dark Horse|2013
OneRepublic|Counting Stars|2013
Avicii|Hey Brother|2013
Bastille|Pompeii|2013
Pitbull|Timber|2013
One Direction|Story of My Life|2013
Idina Menzel|Let It Go|2013
Magic!|Rude|2013
Nico & Vinz|Am I Wrong|2013
Tove Lo|Habits (Stay High)|2013
Selena Gomez|Come & Get It|2013
Ellie Goulding|Burn|2013
Miley Cyrus|We Can't Stop|2013
Jason Derulo|Talk Dirty|2013
Taylor Swift|Blank Space|2014
Taylor Swift|Style|2014
Coldplay|A Sky Full of Stars|2014
Maroon 5|Sugar|2014
Nicki Minaj|Anaconda|2014
Ariana Grande|Problem|2014
Ariana Grande|Break Free|2014
Jessie J|Bang Bang|2014
Clean Bandit|Rather Be|2014
Sam Smith|Stay with Me|2014
Ed Sheeran|Sing|2014
Ed Sheeran|Photograph|2014
Enrique Iglesias|Bailando|2014
Fetty Wap|Trap Queen|2014
Ellie Goulding|Love Me Like You Do|2015
Fifth Harmony|Worth It|2015
Demi Lovato|Cool for the Summer|2015
Drake|Hotline Bling|2015
The Weeknd|The Hills|2015
Justin Bieber|Love Yourself|2015
Justin Bieber|What Do You Mean?|2015
Shawn Mendes|Stitches|2015
DNCE|Cake by the Ocean|2015
X Ambassadors|Renegades|2015
Lukas Graham|7 Years|2015
Twenty One Pilots|Ride|2015
Kendrick Lamar|Alright|2015
Jason Derulo|Want to Want Me|2015
Zara Larsson|Lush Life|2015
Twenty One Pilots|Heathens|2016
Sia|Cheap Thrills|2016
Fifth Harmony|Work from Home|2016
Calvin Harris|This Is What You Came For|2016
Drake|One Dance|2016
Bruno Mars|24K Magic|2016
Bruno Mars|That's What I Like|2016
Beyoncé|Formation|2016
Ariana Grande|Side to Side|2016
Ariana Grande|Into You|2016
Zayn|Pillowtalk|2016
James Arthur|Say You Won't Let Go|2016
Clean Bandit|Rockabye|2016
Shawn Mendes|Treat You Better|2016
Migos|Bad and Boujee|2016
Ed Sheeran|Perfect|2017
Ed Sheeran|Castle on the Hill|2017
Taylor Swift|Look What You Made Me Do|2017
Imagine Dragons|Thunder|2017
Harry Styles|Sign of the Times|2017
Post Malone|Rockstar|2017
Shawn Mendes|There's Nothing Holdin' Me Back|2017
Kendrick Lamar|DNA.|2017
Lizzo|Truth Hurts|2017
The Chainsmokers|Something Just Like This|2017
Sam Hunt|Body Like a Back Road|2017
Demi Lovato|Sorry Not Sorry|2017
Maroon 5|Girls Like You|2017
Måneskin|Beggin'|2017
Panic! at the Disco|High Hopes|2018
Ariana Grande|No Tears Left to Cry|2018
Drake|In My Feelings|2018
Travis Scott|Sicko Mode|2018
Halsey|Without Me|2018
Calvin Harris|One Kiss|2018
Lil Nas X|Old Town Road|2018
Billie Eilish|When the Party's Over|2018
Zedd|The Middle|2018
Marshmello|Happier|2018
Taylor Swift|Cruel Summer|2019
Lizzo|Juice|2019
Post Malone|Circles|2019
The Weeknd|Blinding Lights|2019
Shawn Mendes|Señorita|2019
Doja Cat|Say So|2019
Roddy Ricch|The Box|2019
Harry Styles|Adore You|2019
Selena Gomez|Lose You to Love Me|2019
Lewis Capaldi|Before You Go|2019
Lady Gaga|Rain on Me|2020
Taylor Swift|Cardigan|2020
Ariana Grande|Positions|2020
Dua Lipa|Physical|2020
The Weeknd|Save Your Tears|2020
Miley Cyrus|Midnight Sky|2020
Blackpink|How You Like That|2020
24kGoldn|Mood|2020
Jason Derulo|Savage Love|2020
BTS|Butter|2021
Lil Nas X|Montero (Call Me by Your Name)|2021
Doja Cat|Kiss Me More|2021
Olivia Rodrigo|Deja Vu|2021
Ed Sheeran|Bad Habits|2021
Ed Sheeran|Shivers|2021
Justin Bieber|Peaches|2021
Silk Sonic|Leave the Door Open|2021
Gayle|abcdefu|2021
Billie Eilish|Happier Than Ever|2021
Elton John & Dua Lipa|Cold Heart|2021
Sam Smith|Unholy|2022
Nicki Minaj|Super Freaky Girl|2022
Jack Harlow|First Class|2022
Harry Styles|Late Night Talking|2022
SZA|Snooze|2022
Beyoncé|Cuff It|2022
Noah Kahan|Stick Season|2022
Zach Bryan|Something in the Orange|2022
Sabrina Carpenter|Nonsense|2022
Djo|End of Beginning|2022
Raye|Escapism|2022
Imagine Dragons|Bones|2022
Olivia Rodrigo|Vampire|2023
Dua Lipa|Dance the Night|2023
Dua Lipa|Houdini|2023
Tate McRae|Greedy|2023
Jung Kook|Seven|2023
Teddy Swims|Lose Control|2023
Zach Bryan|I Remember Everything|2023
Chappell Roan|Hot to Go!|2023
Sabrina Carpenter|Feather|2023
Sabrina Carpenter|Please Please Please|2024
Sabrina Carpenter|Taste|2024
Ariana Grande|We Can't Be Friends (Wait for Your Love)|2024
Post Malone|I Had Some Help|2024
Charli XCX|360|2024
Tommy Richman|Million Dollar Baby|2024
Kendrick Lamar|Luther|2024
Lola Young|Messy|2024
Gigi Perez|Sailor Song|2024
Myles Smith|Stargazing|2024
Taylor Swift|Fortnight|2024
Bad Bunny|DTMF|2025
Justin Bieber|Daisies|2025
Huntrix|Golden|2025
Ed Sheeran|Azizam|2025
Ed Sheeran|Sapphire|2025
Benson Boone|Mystical Magical|2025
Chappell Roan|The Subway|2025
Taylor Swift|Opalite|2025
Doechii|Anxiety|2025
Tate McRae|Sports Car|2025
`;
export const MORE = LIST.trim().split('\n').map((l) => { const [artist, title, year] = l.split('|'); return { artist, title, year: Number(year) }; });
