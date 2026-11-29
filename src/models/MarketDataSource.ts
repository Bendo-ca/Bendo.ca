import mongoose,{Schema}from"mongoose";
const schema=new Schema({provider:{type:String,enum:["cmhc","statcan","bendo"],required:true},datasetName:{type:String,required:true},datasetVersionOrPeriod:String,licenceName:String,sourceUrl:String,retrievedAt:{type:Date,required:true},methodologyNote:String,isActive:{type:Boolean,default:true}},{timestamps:true});
schema.index({provider:1,datasetName:1,datasetVersionOrPeriod:1},{unique:true});
export default mongoose.models.MarketDataSource||mongoose.model("MarketDataSource",schema);
