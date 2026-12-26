import {
    ITemplateModel,
    IProperyInspection,
    IPropertyInspectionResponse,
    IRentalDepositPaymentEvent
} from "./generated/org.accordproject.rentaldepositwith@0.2.0";
import { IMonetaryAmount, CurrencyCode } from './generated/org.accordproject.money@0.3.0';

const NS = 'org.accordproject.rentaldepositwith@0.2.0';

function monetary(doubleValue: number, currencyCode: CurrencyCode): IMonetaryAmount {
    return {
        $class: 'org.accordproject.money@0.3.0.MonetaryAmount',
        doubleValue,
        currencyCode,
    };
}

type RentalDepositWithResponse = {
    result: IPropertyInspectionResponse;
    events: IRentalDepositPaymentEvent[];
};

// @ts-ignore TemplateLogic is imported by the runtime
class RentalDepositWithLogic extends TemplateLogic<ITemplateModel> {
    // @ts-ignore now is passed by the runtime
    async trigger(data: ITemplateModel, request: IProperyInspection, _state: unknown, now: string): Promise<RentalDepositWithResponse> {
        const totalPenalty = request.penalties.reduce((sum, penalty) => sum + penalty.amount.doubleValue, 0.0);
        const balance = data.depositAmount.doubleValue - totalPenalty;

        const event: IRentalDepositPaymentEvent = {
            $class: `${NS}.RentalDepositPaymentEvent`,
            $timestamp: now,
            amount: monetary(balance, data.depositAmount.currencyCode),
            description: ''
        };

        return {
            result: {
                balance: monetary(balance, data.depositAmount.currencyCode),
                $timestamp: now,
                $class: `${NS}.PropertyInspectionResponse`
            },
            events: [event]
        };
    }
}

export default RentalDepositWithLogic;
