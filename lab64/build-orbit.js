// Orbit Catch. Run "node build-orbit.js" to assemble a direct-entry N64 image.
// Original MIPS program. No boot firmware, game assets or dependencies.
const words=[], labels={}, refs=[];
function emit(w){words.push(w>>>0)}
function mark(k){labels[k]=words.length}
function i(op,t,s,n){emit(op<<26|s<<21|t<<16|(n&65535))}
function add(t,s,n){i(9,t,s,n)}
function li(t,c){i(15,t,0,c>>>16);if(c&65535)i(13,t,t,c)}
function sw(t,n,s){if(n<-32768||n>32767)throw Error('offset');i(43,t,s,n)}
function reg(d,s,t,f){emit(s<<21|t<<16|d<<11|f)}
function branch(op,s,t,label){refs.push([words.length,label]);i(op,t,s,0);emit(0)}
function jump(label){branch(4,0,0,label)}
// s0 video, s1 SI, s2 PIF packet, s3 screen, s4 paddle x, s5 star x,
// s6 descending row, s7 score. All horizontal positions use pixel pairs.
const VI=16, SI=17, packet=18, fb=19, x=20, goal=21, row=22, score=23;
li(VI,0xa4400000);li(SI,0xa4800000);li(packet,0xa0101000);li(fb,0xa0200000);
[0x320e,0x200000,320,512,0,0x03e52239,525,3093,0x0c150c15,0x006c02ec,
 0x002501ff,0x000e0204,512,1024].forEach((v,k)=>{li(8,v);sw(8,k*4,VI)});
const mint=0x37bb37bb, rose=0xfa95fa95, honey=0xfec7fec7, plum=0x62a362a3;
li(12,mint);li(13,honey);li(14,rose);li(15,plum);
function bar(base,color,n,len){for(let j=0;j<len;j++)sw(color,n+4*j,base)}
function point(dst,base,pos){emit(pos<<16|dst<<11|2<<6);reg(dst,base,dst,33)}
function address(dst,pos){li(dst,0xa0200000+pos)}
function tray(color){
 point(9,24,x);
 bar(9,color,-640,2);bar(9,color,-640+64,2);
 bar(9,color,0,18);bar(9,color,640,18);
}
function star(color){
 point(10,row,goal);
 for(let y=0;y<9;y++){
  const n=[1,1,3,5,5,5,3,1,1][y];
  bar(10,color,y*640+(5-n)*2,n);
 }
}
address(24,218*640);address(25,209*640);
add(x,0,71);add(score,0,0);
for(let j=0;j<8;j++)for(let y=0;y<3;y++)bar(fb,15,(10+y)*640+100+j*68,12);
for(let j=0;j<20;j++){
 address(8,(25+j*10)*640);bar(8,15,12,2);bar(8,15,620,2);
}
mark('drop');
// Table gives each successive star a new starting column.
li(8,0x80002000);reg(8,8,score,33);i(36,goal,8,0);
address(row,25*640);
mark('frame');
tray(12);star(13);
mark('wait');i(35,8,VI,16);add(9,0,512);branch(5,8,9,'wait');
// Send a Joybus read-controller command. The response is in packet+4.
li(8,0xff010401);sw(8,0,packet);li(8,0xfe000000);sw(8,8,packet);
add(8,0,1);sw(8,60,packet);
li(11,0x1fc007c0);
for (const offset of [16,4]){
 sw(packet,0,SI);sw(11,offset,SI);
 mark('busy'+offset);i(35,8,SI,24);i(12,8,8,3);branch(5,8,0,'busy'+offset);
}
i(37,11,packet,4);
tray(0);star(0);
i(12,8,11,512);branch(4,8,0,'right');
i(11,8,x,10);branch(5,8,0,'right');add(x,x,-4);
mark('right');i(12,8,11,256);branch(4,8,0,'fall');
i(11,8,x,132);branch(4,8,0,'fall');add(x,x,4);
mark('fall');add(row,row,640*4);branch(5,row,25,'frame');
// Horizontal overlap: goal+5 > x and goal < x+18.
add(8,goal,5);reg(9,x,8,43);branch(4,9,0,'miss');
add(8,x,18);reg(9,goal,8,43);branch(4,9,0,'miss');
add(8,fb,6500);add(9,0,0);
mark('meter');branch(4,9,score,'paint');add(8,8,68);add(9,9,1);jump('meter');
mark('paint');for(let y=0;y<3;y++)bar(8,13,y*640,12);
add(score,score,1);add(9,0,8);branch(5,score,9,'drop');
tray(12);address(8,96*640+252);
for(let j=0;j<32;j++)bar(8,12,(j<10?16+j:36-j)*640+j*4,3);
jump('done');
mark('miss');tray(14);star(14);address(8,95*640+264);
for(let j=0;j<26;j++){
 bar(8,14,j*1280+j*4,3);bar(8,14,j*1280+(25-j)*4,3);
}
mark('done');emit(13);
for(const [idx,k] of refs){
 if(!(k in labels))throw Error(k);
 words[idx]=(words[idx]|((labels[k]-idx-1)&65535))>>>0;
}
if(words.length>1792)throw Error('code overlaps data');
const rom=Buffer.alloc(0x3000);
rom.writeUInt32BE(0x80371240,0);rom.writeUInt32BE(15,4);rom.writeUInt32BE(0x80000400,8);
rom.write('ORBIT CATCH         ',32);rom.write('NOCE',59);
words.forEach((w,k)=>rom.writeUInt32BE(w,4096+k*4));
rom.set([31,109,53,131,72,20,96,48],0x2c00);
require('fs').writeFileSync(__dirname+'/orbit.z64',rom);


