import { ITemplateModel, IVolumeDiscountRequest, IVolumeDiscountResponse } from './generated/org.accordproject.volumediscount@0.2.0';

type VolumeDiscountResult = {
    result: IVolumeDiscountResponse;
};

// @ts-ignore TemplateLogic is injected by the runtime
class VolumeDiscountLogic extends TemplateLogic<ITemplateModel> {
    // @ts-ignore now is passed by the runtime
    async trigger(data: ITemplateModel, request: IVolumeDiscountRequest, _state: unknown, now: string): Promise<VolumeDiscountResult> {
        let discountRate: number;
        const chargeVolume = request.netAnnualChargeVolume.doubleValue;
        if (chargeVolume < data.firstVolume) {
            discountRate = data.firstRate;
        } else if (chargeVolume < data.secondVolume) {
            discountRate = data.secondRate;
        } else {
            discountRate = data.thirdRate;
        }
        return {
            result: {
                $class: 'org.accordproject.volumediscount@0.2.0.VolumeDiscountResponse',
                $timestamp: now,
                discountRate,
            },
        };
    }
}

export default VolumeDiscountLogic;
