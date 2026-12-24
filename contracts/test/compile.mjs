import solc from 'solc';import fs from 'fs';
const dir=new URL('../',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1');const sources={};
for(const f of fs.readdirSync(dir).filter(f=>f.endsWith('.sol')))sources[f]={content:fs.readFileSync(dir+f,'utf8')};
sources['Mocks.sol']={content:`// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
contract Tok{mapping(address=>uint256) public balanceOf;function mint(address a,uint256 v)external{balanceOf[a]+=v;}
function transfer(address t,uint256 v)external returns(bool){require(balanceOf[msg.sender]>=v);balanceOf[msg.sender]-=v;balanceOf[t]+=v;return true;}}
contract NoRet{mapping(address=>uint256) public balanceOf;function mint(address a,uint256 v)external{balanceOf[a]+=v;}
function transfer(address t,uint256 v)external{require(balanceOf[msg.sender]>=v);balanceOf[msg.sender]-=v;balanceOf[t]+=v;}}
contract FalseTok{mapping(address=>uint256) public balanceOf;function mint(address a,uint256 v)external{balanceOf[a]+=v;}
function transfer(address,uint256)external pure returns(bool){return false;}}
interface V{function spend(address,address,uint256,bytes32)external;}
contract Thief{bool public tried;bool public worked;function go(address v,uint256 a)external{V(v).spend(address(0),address(this),a,0);}
receive()external payable{if(!tried){tried=true;try V(msg.sender).spend(address(0),address(this),msg.value,0){worked=true;}catch{}}}}`};
const out=JSON.parse(solc.compile(JSON.stringify({language:'Solidity',sources,settings:{optimizer:{enabled:true,runs:200},evmVersion:'paris',outputSelection:{'*':{'*':['abi','evm.bytecode.object','evm.deployedBytecode.object']}}}})));
for(const e of out.errors||[])console.log(e.formattedMessage);
if((out.errors||[]).some(e=>e.severity==='error'))process.exit(1);
const art={};for(const f in out.contracts)for(const n in out.contracts[f]){const c=out.contracts[f][n];art[n]={abi:c.abi,bytecode:'0x'+c.evm.bytecode.object};if(!f.startsWith('Mocks'))console.log(n,c.evm.deployedBytecode.object.length/2,'bytes');}
// The tests can run this twice at once: each run writes its own file, then puts it in place whole.
const artOnly=process.argv.includes('--art-only');const place=new URL('art.json',import.meta.url);const own=new URL(`art.json.${process.pid}.tmp`,import.meta.url);
fs.writeFileSync(own,JSON.stringify(art));
try{fs.renameSync(own,place)}catch(e){fs.rmSync(own,{force:true});if(!artOnly||!fs.existsSync(place))throw e}
if(!artOnly)for(const n of ['SleetClock','SleetRegistry','SleetVault','SleetVaultFactory'])fs.writeFileSync(new URL('../../data/abi/'+n+'.json',import.meta.url),JSON.stringify(art[n].abi,null,1));
