import type {
    ICounterResponse,
    ICounterState,
    IPaymentObligationEvent,
    ITemplateModel,
    IContractSigned,
    ISingleButtonPress,
    IDoubleButtonPress,
    ILongButtonPress,
    IPaymentReceived,
} from "./generated/org.accordproject.paymentuponiot@0.2.0";

const NS = "org.accordproject.paymentuponiot@0.2.0";
const ContractLifecycleStatus = {
    INITIALIZED: 'INITIALIZED' as ICounterState['status'],
    RUNNING: 'RUNNING' as ICounterState['status'],
    COMPLETED: 'COMPLETED' as ICounterState['status'],
};

// Union of all possible request types for this contract
type IoTRequest =
    | IContractSigned
    | ISingleButtonPress
    | IDoubleButtonPress
    | ILongButtonPress
    | IPaymentReceived;

interface IoTResponse extends EngineResponse<ICounterState> {
    result: ICounterResponse;
    state: ICounterState;
    events: IPaymentObligationEvent[];
}

// @ts-ignore TemplateLogic is imported by the runtime
class PaymentUponIoTLogic extends TemplateLogic<ITemplateModel, ICounterState> {

    // @ts-ignore InitResponse is imported by the runtime
    async init(data: ITemplateModel): Promise<InitResponse<ICounterState>> {
        return {
            state: {
                $class: `${NS}.CounterState`,
                $identifier: data.$identifier,
                status: ContractLifecycleStatus.INITIALIZED,
                counter: 0.0,
                paymentCount: 0.0,
            }
        };
    }

    private makeCounterResponse(state: ICounterState, now: string): ICounterResponse {
        return {
            $class: `${NS}.CounterResponse`,
            $timestamp: now,
            counter: state.counter,
            paymentCount: state.paymentCount,
        };
    }

    /**
     * Handle ContractSigned: transitions state from INITIALIZED to RUNNING.
     */
    private handleContractSigned(
        data: ITemplateModel,
        state: ICounterState,
        now: string
    ): IoTResponse {
        if (state.status !== "INITIALIZED") {
            throw new Error(`Contract state is invalid ${state.status}`);
        }
        const newState: ICounterState = {
            ...state,
            status: ContractLifecycleStatus.RUNNING,
        };
        return {
            result: this.makeCounterResponse(newState, now),
            state: newState,
            events: [],
        };
    }

    /**
     * Handle SingleButtonPress: increments the counter by 1.
     * Contract must be RUNNING.
     */
    private handleIncrement(
        data: ITemplateModel,
        state: ICounterState,
        now: string
    ): IoTResponse {
        if (state.status !== "RUNNING") {
            throw new Error("Contract is not running.");
        }
        const newState: ICounterState = {
            ...state,
            counter: state.counter + 1.0,
        };
        return {
            result: this.makeCounterResponse(newState, now),
            state: newState,
            events: [],
        };
    }

    /**
     * Handle DoubleButtonPress: decrements the counter (floored at 0).
     * Contract must be RUNNING.
     */
    private handleDecrement(
        data: ITemplateModel,
        state: ICounterState,
        now: string
    ): IoTResponse {
        if (state.status !== "RUNNING") {
            throw new Error("Contract is not running.");
        }
        const newState: ICounterState = {
            ...state,
            counter: Math.max(0.0, state.counter - 1.0),
        };
        return {
            result: this.makeCounterResponse(newState, now),
            state: newState,
            events: [],
        };
    }

    /**
     * Handle LongButtonPress: emits a PaymentObligationEvent for the outstanding balance.
     * Contract must be RUNNING.
     */
    private handleRequestForPayment(
        data: ITemplateModel,
        state: ICounterState,
        now: string
    ): IoTResponse {
        if (state.status !== "RUNNING") {
            throw new Error("Contract is not running.");
        }
        const event: IPaymentObligationEvent = {
            $class: `${NS}.PaymentObligationEvent`,
            $timestamp: now,
            amount: {
                $class: 'org.accordproject.money@0.3.0.MonetaryAmount',
                doubleValue: data.amountPerUnit.doubleValue * state.counter,
                currencyCode: data.amountPerUnit.currencyCode,
            },
            description: `${data.buyer} should pay outstanding balance to ${data.seller}`,
        };
        return {
            result: this.makeCounterResponse(state, now),
            state,
            events: [event],
        };
    }

    /**
     * Handle PaymentReceived: decrements the counter by units paid,
     * increments paymentCount, and transitions to COMPLETED if payment threshold is reached.
     * Contract must be RUNNING.
     */
    private handlePaymentReceived(
        data: ITemplateModel,
        request: IPaymentReceived,
        state: ICounterState,
        now: string
    ): IoTResponse {
        if (state.status !== "RUNNING") {
            throw new Error("Contract is not running.");
        }
        if (request.amount.doubleValue < 0.0) {
            throw new Error("Payment must be positive.");
        }
        if (request.amount.currencyCode !== data.amountPerUnit.currencyCode) {
            throw new Error("Payments must be in the currency of the contract.");
        }

        const newPaymentCount = state.paymentCount + 1.0;
        const newStatus: ICounterState['status'] =
            newPaymentCount >= data.paymentCount ? ContractLifecycleStatus.COMPLETED : ContractLifecycleStatus.RUNNING;

        const unitsPaid = Math.max(
            0,
            Math.floor(request.amount.doubleValue / data.amountPerUnit.doubleValue)
        );
        const newCounter = Math.max(0.0, state.counter - unitsPaid);

        const newState: ICounterState = {
            $class: `${NS}.CounterState`,
            $identifier: state.$identifier,
            status: newStatus,
            counter: newCounter,
            paymentCount: newPaymentCount,
        };

        return {
            result: this.makeCounterResponse(newState, now),
            state: newState,
            events: [],
        };
    }

    // @ts-ignore now is passed by the runtime
    async trigger(
        data: ITemplateModel,
        request: IoTRequest,
        state: ICounterState,
        now: string
    ): Promise<IoTResponse> {
        const req = request;

        switch (req.$class) {
            case `${NS}.ContractSigned`:
                return this.handleContractSigned(data, state, now);

            case `${NS}.SingleButtonPress`:
                return this.handleIncrement(data, state, now);

            case `${NS}.DoubleButtonPress`:
                return this.handleDecrement(data, state, now);

            case `${NS}.LongButtonPress`:
                return this.handleRequestForPayment(data, state, now);

            case `${NS}.PaymentReceived`:
                return this.handlePaymentReceived(data, req as IPaymentReceived, state, now);

            default:
                throw new Error(`Unsupported request type: ${req.$class}`);
        }
    }
}

export default PaymentUponIoTLogic;
